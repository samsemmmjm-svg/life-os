import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import express from 'express';
import initSqlJs from 'sql.js';
import {createApiRouter} from '../server/api.mjs';
import {withLocale} from '../server/i18n.mjs';
import {openStore} from '../server/store.mjs';

/** M4: a first-run passcode is set from the app, hashed in the settings table. */
async function fixture(t, routerOptions = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'life-os-passcode-'));
  const path = join(dir, 'life.sqlite');
  let store, server, base;

  async function start() {
    store = await openStore(path);
    const app = express();
    app.use(withLocale);
    app.use('/api', express.json({limit: '128kb'}), createApiRouter(store, routerOptions));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
  }

  async function stop() {
    try {
      if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    } finally {
      server = undefined;
      store?.close();
      store = undefined;
    }
  }

  t.after(async () => {
    try { await stop(); } finally { await rm(dir, {recursive: true, force: true}); }
  });
  await start();

  async function call(endpoint, {method = 'GET', body, token} = {}) {
    const response = await fetch(base + endpoint, {
      method,
      headers: {
        ...(body === undefined ? {} : {'Content-Type': 'application/json'}),
        ...(token ? {Authorization: `Bearer ${token}`} : {}),
      },
      ...(body === undefined ? {} : {body: JSON.stringify(body)}),
      signal: AbortSignal.timeout(5000),
    });
    const text = await response.text();
    return {status: response.status, body: text ? JSON.parse(text) : null};
  }

  const login = (passcode) => call('/auth/login', {method: 'POST', body: {passcode}});

  return {
    dir, path, call, login,
    async restart() { await stop(); await start(); },
  };
}

test('a fresh installation reports the default passcode as weak', async (t) => {
  const {call} = await fixture(t);
  const status = await call('/auth/status');
  assert.equal(status.status, 200);
  assert.equal(status.body.protected, true);
  assert.equal(status.body.authenticated, false);
  assert.equal(status.body.weakPasscode, true);
});

test('setting a passcode from the app replaces the default and retires old sessions', async (t) => {
  const {call, login} = await fixture(t);

  const fresh = await login('1234');
  assert.equal(fresh.status, 200);
  assert.equal(typeof fresh.body.token, 'string');

  const weak = await call('/auth/passcode', {method: 'POST', token: fresh.body.token, body: {current: '1234', next: '123456'}});
  assert.equal(weak.status, 400);
  assert.match(weak.body.error, /\p{Script=Arabic}/u);

  const same = await call('/auth/passcode', {method: 'POST', token: fresh.body.token, body: {current: '1234', next: '1234'}});
  assert.equal(same.status, 400);

  const wrongCurrent = await call('/auth/passcode', {method: 'POST', token: fresh.body.token, body: {current: 'nope', next: 'masar-2026'}});
  assert.equal(wrongCurrent.status, 401);

  const changed = await call('/auth/passcode', {method: 'POST', token: fresh.body.token, body: {current: '1234', next: 'masar-2026'}});
  assert.equal(changed.status, 200);
  assert.deepEqual(changed.body, {changed: true});

  // The change rotates the signing secret, so the previous token stops working.
  const stale = await call('/bootstrap?date=2024-03-01', {token: fresh.body.token});
  assert.equal(stale.status, 401);

  assert.equal((await login('1234')).status, 401);
  const next = await login('masar-2026');
  assert.equal(next.status, 200);

  // Going back to the shared default is refused with its own message.
  const backToDefault = await call('/auth/passcode', {method: 'POST', token: next.body.token, body: {current: 'masar-2026', next: '1234'}});
  assert.equal(backToDefault.status, 400);
  assert.match(backToDefault.body.error, /\p{Script=Arabic}/u);
  assert.equal((await login('masar-2026')).status, 200);

  const status = await call('/auth/status', {token: next.body.token});
  assert.equal(status.body.authenticated, true);
  assert.equal(status.body.weakPasscode, false);

  const bootstrap = await call('/bootstrap?date=2024-03-01', {token: next.body.token});
  assert.equal(bootstrap.status, 200);
});

test('a passcode set from the app survives a restart, and is stored hashed', async (t) => {
  const {call, login, restart, path} = await fixture(t);
  const fresh = await login('1234');
  assert.equal((await call('/auth/passcode', {method: 'POST', token: fresh.body.token, body: {current: '1234', next: 'masar-2026'}})).status, 200);

  await restart();

  assert.equal((await login('1234')).status, 401);
  assert.equal((await login('masar-2026')).status, 200);

  const store = await openStore(path);
  try {
    const stored = store.getSetting('passcodeHash');
    assert.equal(typeof stored, 'string');
    assert.equal(stored.includes('masar-2026'), false);
    assert.equal(JSON.parse(stored).hash.length, 64);
    assert.equal(typeof store.getSetting('sessionSecret'), 'string');
  } finally {
    store.close();
  }
});

test('an explicit environment passcode stays in charge of the app', async (t) => {
  const {call, login} = await fixture(t, {envPasscode: 'env-secret-01'});

  const status = await call('/auth/status');
  assert.equal(status.body.weakPasscode, false);

  const session = await login('env-secret-01');
  assert.equal(session.status, 200);

  const attempt = await call('/auth/passcode', {method: 'POST', token: session.body.token, body: {current: 'env-secret-01', next: 'masar-2026'}});
  assert.equal(attempt.status, 409);
  assert.match(attempt.body.error, /\p{Script=Arabic}/u);
});

test('restoring a backup made before the passcode existed never resets the lock', async (t) => {
  const {call, login, restart, path, dir} = await fixture(t);
  const first = await login('1234');
  const changed = await call('/auth/passcode', {method: 'POST', token: first.body.token, body: {current: '1234', next: 'masar-2026'}});
  assert.equal(changed.status, 200);
  const session = await login('masar-2026');
  assert.equal(session.status, 200);

  // An older installation: same tables, no settings table, user_version 2.
  const {Database} = await initSqlJs();
  const legacy = new Database(await readFile(path));
  legacy.run('DROP TABLE settings; PRAGMA user_version = 2;');
  await mkdir(join(dir, 'backups'), {recursive: true});
  await writeFile(join(dir, 'backups', 'life-2026-01-01.sqlite'), Buffer.from(legacy.export()));
  legacy.close();

  const restored = await call('/backups/life-2026-01-01.sqlite/restore', {method: 'POST', token: session.body.token, body: {}});
  assert.equal(restored.status, 200, JSON.stringify(restored.body));
  assert.equal(restored.body.restored, true);

  await restart();

  // The passcode is a property of this device, so it survives the restore.
  assert.equal((await login('1234')).status, 401);
  assert.equal((await login('masar-2026')).status, 200);
});

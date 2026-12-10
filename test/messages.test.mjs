import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {localeFrom, translate} from '../server/i18n.mjs';
import {messages, serverLocales} from '../server/messages.mjs';

const arabic = /[\u0600-\u06FF]/u;
const placeholder = /\{(\w+)\}/gu;
const placeholders = (value) => [...new Set([...value.matchAll(placeholder)].map((match) => match[1]))].sort();

test('the server catalog is complete for the three languages', () => {
  const keys = Object.keys(messages.ar).sort();
  assert.deepEqual(serverLocales, ['ar', 'en', 'fr']);
  assert.equal(new Set(keys).size, keys.length, 'duplicate key in the Arabic catalog');

  for (const locale of serverLocales) {
    assert.deepEqual(Object.keys(messages[locale]).sort(), keys, `${locale} must mirror the Arabic keys`);
    for (const key of keys) {
      const value = messages[locale][key];
      assert.equal(typeof value, 'string', `${locale}:${key} must be a string`);
      assert.ok(value.trim().length > 0, `${locale}:${key} is empty`);
      assert.deepEqual(placeholders(value), placeholders(messages.ar[key]), `${locale}:${key} placeholders differ`);
    }
  }
});

test('English and French server messages contain no Arabic', () => {
  for (const locale of ['en', 'fr']) {
    for (const [key, value] of Object.entries(messages[locale])) {
      assert.doesNotMatch(value, arabic, `${locale}:${key} still contains Arabic`);
    }
  }
});

test('Accept-Language picks the first supported language', () => {
  assert.equal(localeFrom(undefined), 'ar');
  assert.equal(localeFrom(''), 'ar');
  assert.equal(localeFrom('ar'), 'ar');
  assert.equal(localeFrom('en'), 'en');
  assert.equal(localeFrom('fr'), 'fr');
  assert.equal(localeFrom('en-US,en;q=0.9'), 'en');
  assert.equal(localeFrom('fr-CA,fr;q=0.8,en;q=0.4'), 'fr');
  assert.equal(localeFrom('de-DE'), 'ar');
  assert.equal(localeFrom('de,fr;q=0.7'), 'fr');
  assert.equal(localeFrom('fr;q=0'), 'ar');
  assert.equal(localeFrom('*'), 'ar');
});

test('translate fills parameters and falls back safely', () => {
  assert.equal(translate('en', 'error.taskNotFound'), 'Task not found.');
  assert.equal(translate('fr', 'error.taskNotFound'), 'Tâche introuvable.');
  assert.equal(translate('ar', 'error.taskNotFound'), 'المهمة غير موجودة.');
  assert.equal(translate('en', 'error.textTooLong', {field: 'title', max: 120}), 'The “title” field allows at most 120 characters.');
  assert.equal(translate('en', 'error.textTooLong', {field: 'title'}), 'The “title” field allows at most {max} characters.');
  assert.equal(translate('de', 'error.taskNotFound'), 'المهمة غير موجودة.');
  assert.equal(translate('en', 'error.unknownKey'), 'error.unknownKey');
});

test('no Arabic literals stay in the server code outside the catalog', () => {
  const root = new URL('../server/', import.meta.url).pathname;
  const offenders = [];
  for (const entry of readdirSync(root)) {
    if (!entry.endsWith('.mjs') || entry === 'messages.mjs') continue;
    readFileSync(join(root, entry), 'utf8').split('\n').forEach((line, index) => {
      if (arabic.test(line)) offenders.push(`${entry}:${index + 1}: ${line.trim().slice(0, 80)}`);
    });
  }
  assert.deepEqual(offenders, [], 'add these strings to server/messages.mjs');
});

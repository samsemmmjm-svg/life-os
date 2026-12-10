import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {once} from 'node:events';
import {mkdir, mkdtemp, readFile, readdir, rename, rm, rmdir, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import express from 'express';
import initSqlJs from 'sql.js';
import {assertPasscodePolicy, createApiRouter} from '../server/api.mjs';
import {withLocale} from '../server/i18n.mjs';
import {openStore} from '../server/store.mjs';

async function fixture(t, routerOptions = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'life-os-api-'));
  const path = join(dir, 'life.sqlite');
  let store, server, base, token;

  async function start() {
    store = await openStore(path);
    const app = express();
    // Same order as server/index.mjs: locale first, then the JSON body parser.
    app.use(withLocale);
    app.use('/api', express.json({limit: '128kb'}), createApiRouter(store, routerOptions));
    // Body parsing happens before the router, as it does in server/index.mjs.
    app.use((error, _req, res, next) => {
      if (error.type === 'entity.too.large') return res.status(413).json({error: 'البيانات أكبر من الحد المسموح.'});
      if (error.type === 'entity.parse.failed') return res.status(400).json({error: 'البيانات المرسلة غير صالحة.'});
      next(error);
    });
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
    // The router is passcode-protected; sign in once per started server.
    const login = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({passcode: process.env.LIFE_OS_PASSCODE ?? '1234'}),
    });
    if (!login.ok) throw new Error(`login failed with ${login.status}`);
    ({token} = await login.json());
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

  async function request(endpoint, {method = 'GET', status = 200, body, raw, auth = true, lang} = {}) {
    const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body));
    const authorization = auth === false ? {} : {Authorization: `Bearer ${auth === true ? token : auth}`};
    const language = lang ? {'Accept-Language': lang} : {};
    const response = await fetch(base + endpoint, {
      method,
      ...(payload === undefined
        ? {headers: {...authorization, ...language}}
        : {headers: {'Content-Type': 'application/json', ...authorization, ...language}, body: payload}),
      signal: AbortSignal.timeout(5000),
    });
    const result = await response.text();
    assert.equal(response.status, status, `${method} ${endpoint}: ${result}`);
    if (status === 204) {
      assert.equal(result, '');
      return;
    }
    assert.match(response.headers.get('Content-Type'), /^application\/json\b/u);
    if (status < 400) assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return JSON.parse(result);
  }

  return {
    dir, path, base, request,
    async restart() { await stop(); await start(); },
    get: (endpoint, status = 200) => request(endpoint, {status}),
    post: (endpoint, body, status = 201) => request(endpoint, {method: 'POST', status, body}),
    patch: (endpoint, body, status = 200) => request(endpoint, {method: 'PATCH', status, body}),
    put: (endpoint, body, status = 200) => request(endpoint, {method: 'PUT', status, body}),
    remove: (endpoint, status = 204) => request(endpoint, {method: 'DELETE', status}),
  };
}

function assertArabicError(result) {
  assert.deepEqual(Object.keys(result), ['error']);
  assert.equal(typeof result.error, 'string');
  assert.match(result.error, /\p{Script=Arabic}/u);
}

function assertTimestamp(value) {
  assert.equal(new Date(value).toISOString(), value);
}

const bootstrap = '/bootstrap?date=2024-03-01';

test('bootstrap starts empty and tasks preserve or clear completion days on status transitions', async (t) => {
  const {get, post, patch, remove} = await fixture(t);
  assert.deepEqual(await get(bootstrap), {
    tasks: [], notes: [], habits: [], sessions: [], timerSettings: {focusMinutes: 25, breakMinutes: 5},
  });

  const task = await post('/tasks', {title: "اقرأ 'كتابًا'", dueDate: '2024-02-29'});
  assert.ok(Number.isSafeInteger(task.id) && task.id > 0);
  assertTimestamp(task.createdAt);
  assert.deepEqual(task, {
    id: task.id, title: "اقرأ 'كتابًا'", details: '', status: 'today', priority: 'medium',
    dueDate: '2024-02-29', completedDate: null, recurrence: 'none', seriesId: null,
    createdAt: task.createdAt, updatedAt: task.createdAt,
  });
  const endpoint = `/tasks/${task.id}`;
  const done = await patch(endpoint, {status: 'done', date: '2024-03-01', priority: 'high'});
  assert.equal(done.completedDate, '2024-03-01');
  assert.equal(done.priority, 'high');
  assert.equal(done.createdAt, task.createdAt);
  assertTimestamp(done.updatedAt);

  const edited = await patch(endpoint, {details: 'صفحتان', dueDate: null, date: '2024-03-02'});
  assert.equal(edited.completedDate, done.completedDate);
  assert.equal(edited.dueDate, null);
  assert.equal(edited.details, 'صفحتان');
  const reopened = await patch(endpoint, {status: 'upcoming', date: '2024-03-02'});
  assert.equal(reopened.completedDate, null);
  const completedAgain = await patch(endpoint, {status: 'done', date: '2024-03-03'});
  assert.equal(completedAgain.completedDate, '2024-03-03');
  assert.deepEqual(await get('/tasks'), [completedAgain]);
  assert.deepEqual((await get(bootstrap)).tasks, [completedAgain]);

  await remove(endpoint);
  assertArabicError(await patch(endpoint, {title: 'غير موجود'}, 404));
  assertArabicError(await remove(endpoint, 404));
  assert.deepEqual(await get('/tasks'), []);
});

test('a repeating task is accepted, kept, and its next occurrence shows up through the API', async (t) => {
  const {get, post, patch} = await fixture(t);
  const task = await post('/tasks', {title: 'بريد الأسبوع', dueDate: '2026-12-10', recurrence: 'weekly'});
  assert.equal(task.recurrence, 'weekly');
  assert.equal(task.seriesId, task.id);

  await patch(`/tasks/${task.id}`, {status: 'done', date: '2026-12-10'});
  const rows = await get('/tasks');
  assert.equal(rows.length, 2, 'the finished week and the week after it');
  assert.equal(rows[0].dueDate, '2026-12-17');
  assert.equal(rows[0].status, 'today');
  assert.equal(rows[0].recurrence, 'weekly');
  assert.equal(rows[1].status, 'done');
  assert.equal(rows[1].completedDate, '2026-12-10');
});

test('omitted task and habit dates use the server local day', async (t) => {
  const {get, post} = await fixture(t);
  const dayKey = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const before = dayKey(new Date());
  const task = await post('/tasks', {title: 'مهمة مكتملة', status: 'done'});
  const habit = await post('/habits', {name: 'عادة جديدة'});
  const [listed] = await get('/habits');
  const possibleDays = [before, dayKey(new Date())]; // The test may cross local midnight.
  for (const date of [task.completedDate, habit.days.at(-1).date, listed.days.at(-1).date]) {
    assert.ok(possibleDays.includes(date), `Unexpected local date: ${date}`);
  }
});

test('notes support quick capture, literal search across text and tags, edits, and deletion', async (t) => {
  const {get, post, patch, remove} = await fixture(t);
  const body = ' فكرة اليوم\nمحتوى آخر\n';
  const note = await post('/notes', {body, tags: [' مراجعة ', 'مراجعة', '100%', 'وسم "اقتباس"']});
  assert.equal(note.title, 'فكرة اليوم');
  assert.equal(note.body, body);
  assertTimestamp(note.createdAt);
  assert.deepEqual(note.tags, ['مراجعة', '100%', 'وسم "اقتباس"']);
  const second = await post('/notes', {title: 'عنوان فقط'});
  assert.equal(second.body, '');
  assert.deepEqual(second.tags, []);

  for (const search of ['فكرة', 'محتوى آخر', 'مراجعة', '%', '"اقتباس"']) {
    assert.deepEqual(await get(`/notes?q=${encodeURIComponent(search)}`), [note]);
  }
  assert.deepEqual(await get('/notes?q=لايوجد'), []);
  const endpoint = `/notes/${note.id}`;
  const edited = await patch(endpoint, {title: 'الفكرة المعدلة', tags: []});
  assert.equal(edited.title, 'الفكرة المعدلة');
  assert.equal(edited.body, body);
  assert.deepEqual(await get('/notes?q=مراجعة'), []);
  await remove(endpoint);
  assert.deepEqual(await get('/notes'), [second]);
  assertArabicError(await remove(endpoint, 404));
});

test('habit check-ins are idempotent, calculate streaks past the display window, and cascade on deletion', async (t) => {
  const {get, post, patch, put, remove, path} = await fixture(t);
  const asOf = '2024-03-01';
  const habit = await post(`/habits?date=${asOf}`, {name: 'قراءة'});
  assertTimestamp(habit.createdAt);
  assert.equal(habit.doneToday, false);
  assert.equal(habit.streak, 0);
  assert.deepEqual(habit.days, ['2024-02-24', '2024-02-25', '2024-02-26', '2024-02-27', '2024-02-28', '2024-02-29', asOf]
    .map((date) => ({date, done: false})));

  const checkin = (date, done, status = 200, view = asOf) => put(`/habits/${habit.id}/completions/${date}?date=${view}`, {done}, status);
  let updated;
  for (let n = 22; n <= 29; n++) updated = await checkin(`2024-02-${n}`, true);
  assert.equal(updated.doneToday, false);
  assert.equal(updated.streak, 8);
  assert.deepEqual(await checkin('2024-02-29', true), updated);

  const checked = await checkin(asOf, true);
  assert.equal(checked.doneToday, true);
  assert.equal(checked.streak, 9);
  assert.ok(checked.days.every(({done}) => done));
  const shortened = await checkin('2024-02-28', false);
  assert.equal(shortened.streak, 2);
  assert.deepEqual(await checkin('2024-02-28', false), shortened);
  assert.deepEqual(await get(`/habits?date=${asOf}`), [shortened]);
  const [earlier] = await get('/habits?date=2024-02-28');
  assert.equal(earlier.doneToday, false);
  assert.equal(earlier.streak, 6);
  assertArabicError(await checkin('2024-03-02', true, 400));
  assertArabicError(await checkin('9999-12-31', true, 400, '9999-12-31'));

  const amended = await patch(`/habits/${habit.id}?date=${asOf}`, {description: 'قبل النوم'});
  assert.equal(amended.description, 'قبل النوم');
  assert.equal(amended.streak, 2);
  await remove(`/habits/${habit.id}`);
  assertArabicError(await checkin(asOf, true, 404));
  assert.deepEqual(await get(`/habits?date=${asOf}`), []);

  const {Database} = await initSqlJs();
  const db = new Database(await readFile(path));
  try {
    assert.deepEqual(db.exec('SELECT count(*) FROM habit_completions')[0].values, [[0]]);
  } finally {
    db.close();
  }
});

test('SQLite restart preserves all collections, settings, and the first session for a token', async (t) => {
  const {get, post, patch, put, remove, restart, path} = await fixture(t);
  const task = await post('/tasks', {title: 'مهمة محفوظة', status: 'done', date: '2024-02-29'});
  const note = await post('/notes', {title: 'ملاحظة محفوظة', tags: ['خاص']});
  const habit = await post('/habits?date=2024-03-01', {name: 'المشي'});
  const checked = await put(`/habits/${habit.id}/completions/2024-03-01?date=2024-03-01`, {done: true});
  assert.deepEqual(await get('/timer-settings'), {focusMinutes: 25, breakMinutes: 5});
  assert.deepEqual(await patch('/timer-settings', {focusMinutes: 180}), {focusMinutes: 180, breakMinutes: 5});
  const settings = await patch('/timer-settings', {breakMinutes: 60});
  assert.deepEqual(settings, {focusMinutes: 180, breakMinutes: 60});

  const input = {id: 'timer:token-1', kind: 'focus', minutes: 25, date: '2024-03-01', endedAt: '2024-03-01T01:00:00+03:00'};
  const session = await post('/sessions', input);
  assert.deepEqual(session, {...input, endedAt: '2024-02-29T22:00:00.000Z', label: '', taskId: null});
  assert.deepEqual(await post('/sessions', {...input, minutes: 30, label: 'محاولة ثانية'}, 200), session);
  const saved = await patch(`/sessions/${encodeURIComponent(input.id)}`, {label: 'جلسة عميقة'});
  const extra = await post('/sessions', {...input, id: 'timer-2', kind: 'break', minutes: 5});
  await remove(`/sessions/${extra.id}`);
  assertArabicError(await remove(`/sessions/${extra.id}`, 404));
  const expected = {tasks: [task], notes: [note], habits: [checked], sessions: [saved], timerSettings: settings};
  assert.deepEqual(await get(bootstrap), expected);
  assert.equal((await readFile(path)).subarray(0, 16).toString(), 'SQLite format 3\0');
  assert.equal((await stat(path)).mode & 0o077, 0);

  await restart();
  assert.deepEqual(await get(bootstrap), expected);
  assert.deepEqual(await post('/sessions', input, 200), saved);
  assert.deepEqual(await get('/sessions'), [saved]);
});

test('invalid requests and unknown routes return only an Arabic JSON error', async (t) => {
  const {get, post, patch, put, remove, request} = await fixture(t);
  const errors = await Promise.all([
    get('/bootstrap?date=2025-02-29', 400),
    get('/habits?date=2024-03-01&date=2024-03-02', 400),
    get('/notes?q=a&q=b', 400),
    post('/tasks', {title: '   '}, 400),
    post('/tasks', {title: 'مهمة', status: 'unknown'}, 400),
    post('/tasks', {title: 'مهمة', dueDate: '2024-4-1'}, 400),
    post('/tasks', {title: 'مهمة', recurrence: 'hourly'}, 400),
    post('/tasks', {title: 'مهمة', recurrence: 4}, 400),
    post('/tasks', {title: 'مهمة', date: '2024-04-31'}, 400),
    post('/tasks', [], 400),
    remove('/tasks/12.3', 400),
    post('/notes', {title: '', body: ' '}, 400),
    post('/notes', {title: 'نص', tags: 'bad'}, 400),
    post('/notes', {body: 'x'.repeat(12001)}, 400),
    post('/habits?date=2024-02-30', {name: 'عادة'}, 400),
    put('/habits/1/completions/2024-02-29?date=2024-03-01', {done: 'true'}, 400),
    post('/sessions', {id: 'token', date: '2024-03-01', kind: 'focus', minutes: 25, endedAt: '2024-02-30T00:00:00Z'}, 400),
    post('/sessions', {id: 'token', date: '2024-03-01', kind: 'focus', minutes: 25, endedAt: '2024-03-01T00:00:00Z', taskId: 'abc'}, 400),
    post('/sessions', {id: 'token', date: '2024-03-01', kind: 'focus', minutes: 25, endedAt: '2024-03-01T00:00:00Z', taskId: 1.5}, 400),
    patch('/timer-settings', {focusMinutes: '25'}, 400),
    patch('/timer-settings', {focusMinutes: 0}, 400),
    patch('/timer-settings', {breakMinutes: 61}, 400),
    remove('/sessions/%ZZ', 400),
    get('/unknown', 404),
    request('/tasks', {method: 'POST', status: 400, raw: '{"title":'}),
    post('/notes', {body: 'x'.repeat(131072)}, 413),
  ]);
  for (const error of errors) assertArabicError(error);
  assert.deepEqual(await get(bootstrap), {
    tasks: [], notes: [], habits: [], sessions: [], timerSettings: {focusMinutes: 25, breakMinutes: 5},
  });
});

test('failed snapshot writes restore the last persisted state instead of exposing an unsaved mutation', async (t) => {
  const {dir, path, get, post, patch, restart} = await fixture(t);
  const task = await post('/tasks', {title: 'آخر حالة محفوظة'});
  const bytes = await readFile(path);
  const backup = `${path}.bak`;
  await rename(path, backup);
  await mkdir(path); // Force the snapshot rename to fail even under root.
  try {
    assertArabicError(await patch(`/tasks/${task.id}`, {title: 'تغيير لم يُحفظ'}, 500));
    assert.deepEqual(await get('/tasks'), [task]);
    assert.deepEqual(await readFile(backup), bytes);
    assert.deepEqual((await readdir(dir)).sort(), ['life.sqlite', 'life.sqlite.bak']);
  } finally {
    await rmdir(path);
    await rename(backup, path);
  }
  assert.deepEqual(await readFile(path), bytes);
  const saved = await patch(`/tasks/${task.id}`, {title: 'أصبح الحفظ ممكنًا'});
  await restart();
  assert.deepEqual(await get('/tasks'), [saved]);
});

test('focus sessions link to tasks, survive deletion, and keep the link through backups', async (t) => {
  const {get, post, patch, remove} = await fixture(t);
  const task = await post('/tasks', {title: 'كتابة التقرير'});
  const link = (id, extra = {}) => ({id, kind: 'focus', minutes: 25, date: '2024-03-01', endedAt: '2024-03-01T09:00:00Z', ...extra});

  const linked = await post('/sessions', link('linked', {taskId: task.id}));
  assert.equal(linked.taskId, task.id);
  assert.equal((await get('/sessions')).find(({id}) => id === 'linked').taskId, task.id);

  // A queued session that outlives its task is stored unlinked instead of failing the retry loop.
  const orphan = await post('/sessions', link('orphan', {taskId: 9999}));
  assert.equal(orphan.taskId, null);

  const relinked = await patch('/sessions/orphan', {label: '', taskId: task.id});
  assert.equal(relinked.taskId, task.id);
  assert.equal((await patch('/sessions/orphan', {label: 'تركيز', taskId: null})).taskId, null);
  assertArabicError(await patch('/sessions/orphan', {label: 'تركيز', taskId: 9999}, 400));
  assert.equal((await get('/sessions')).find(({id}) => id === 'orphan').label, 'تركيز');

  await remove(`/tasks/${task.id}`);
  const survived = await get('/sessions');
  assert.equal(survived.length, 2);
  assert.equal(survived.find(({id}) => id === 'linked').taskId, null);
  assert.equal(survived.find(({id}) => id === 'linked').minutes, 25);

  const kept = await post('/tasks', {title: 'مهمة محفوظة'});
  await post('/sessions', link('kept', {taskId: kept.id}));
  const backup = await get('/backup/export');
  assert.equal(backup.version, 2);
  assert.equal(backup.data.sessions.find(({id}) => id === 'kept').taskId, kept.id);

  const imported = await post('/backup/import?date=2024-03-01', backup, 200);
  assert.match(imported.safetyCopy, /^pre-restore-.*\.sqlite$/u, 'a safety copy is written before the import');
  assert.ok((await get('/backups')).some(({name}) => name === imported.safetyCopy), 'and it is listed for restoring');
  const [restoredTask] = (await get('/tasks')).filter(({title}) => title === 'مهمة محفوظة');
  assert.ok(restoredTask && restoredTask.id !== kept.id);
  const restoredSession = (await get('/sessions')).find(({id}) => id === 'kept');
  assert.equal(restoredSession.taskId, restoredTask.id);
});

test('opening a version 1 database adds the optional task link without losing sessions', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'life-os-migrate-'));
  const path = join(dir, 'life.sqlite');
  t.after(() => rm(dir, {recursive: true, force: true}));

  const {Database} = await initSqlJs();
  const legacy = new Database();
  try {
    legacy.run(`CREATE TABLE tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      details TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('today', 'upcoming', 'done')),
      priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
      due_date TEXT,
      completed_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      CHECK ((status = 'done') = (completed_date IS NOT NULL))
    ) STRICT;
    CREATE TABLE notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      tags TEXT NOT NULL CHECK (json_valid(tags) AND json_type(tags) = 'array'),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE habit_completions (
      habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
      day TEXT NOT NULL,
      PRIMARY KEY (habit_id, day)
    ) STRICT, WITHOUT ROWID;
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('focus', 'break')),
      minutes INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND CASE kind WHEN 'focus' THEN 180 ELSE 60 END),
      date TEXT NOT NULL,
      ended_at TEXT NOT NULL,
      label TEXT NOT NULL
    ) STRICT;
    CREATE TABLE timer_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      focus_minutes INTEGER NOT NULL CHECK (focus_minutes BETWEEN 1 AND 180),
      break_minutes INTEGER NOT NULL CHECK (break_minutes BETWEEN 1 AND 60)
    ) STRICT;
    INSERT INTO timer_settings (id, focus_minutes, break_minutes) VALUES (1, 50, 10);
    INSERT INTO sessions (id, kind, minutes, date, ended_at, label)
      VALUES ('old-1', 'focus', 30, '2024-03-01', '2024-03-01T09:00:00.000Z', '');
    PRAGMA user_version = 1;`);
    await writeFile(path, Buffer.from(legacy.export()));
  } finally {
    legacy.close();
  }

  const store = await openStore(path);
  let sessions;
  try {
    sessions = store.listSessions();
  } finally {
    store.close();
  }
  assert.deepEqual(sessions, [{
    id: 'old-1', kind: 'focus', minutes: 30, date: '2024-03-01', endedAt: '2024-03-01T09:00:00.000Z', label: '', taskId: null,
  }]);

  const migrated = new Database(await readFile(path));
  try {
    assert.deepEqual(migrated.exec('PRAGMA user_version')[0].values, [[4]]);
    assert.deepEqual(migrated.exec('SELECT task_id FROM sessions')[0].values, [[null]]);
  } finally {
    migrated.close();
  }
});

test('the API requires a valid token and rejects forged or expired ones', {
  skip: Boolean(process.env.LIFE_OS_PASSCODE || process.env.APP_PASSCODE || process.env.LIFE_OS_SESSION_SECRET) && 'custom passcode configured',
}, async (t) => {
  const {request} = await fixture(t);
  assertArabicError(await request('/tasks', {status: 401, auth: false}));
  assertArabicError(await request('/tasks', {status: 401, auth: 'garbage'}));
  assertArabicError(await request('/tasks', {status: 401, auth: 'payload.garbage'}));
  assert.deepEqual(await request('/auth/status', {auth: false}), {protected: true, authenticated: false, weakPasscode: true});
  assertArabicError(await request('/auth/login', {method: 'POST', status: 401, body: {passcode: 'nope'}, auth: false}));

  const login = await request('/auth/login', {method: 'POST', body: {passcode: '1234'}, auth: false});
  assert.equal(login.authenticated, true);
  assert.equal(typeof login.token, 'string');
  assert.deepEqual(await request('/tasks', {auth: login.token}), []);
  assert.deepEqual(await request('/auth/status', {auth: login.token}), {protected: true, authenticated: true, weakPasscode: true});

  const payload = Buffer.from(JSON.stringify({exp: Date.now() - 60_000}), 'utf8').toString('base64url');
  const signature = createHmac('sha256', '1234:life-os-session-key').update(payload).digest('base64url');
  assertArabicError(await request('/tasks', {status: 401, auth: `${payload}.${signature}`}));
});

test('repeated failed logins are throttled per client', async (t) => {
  const {base, request} = await fixture(t, {loginAttempts: 2, loginWindowMs: 60_000});
  // loginAttempts: 2 blocks the client on the second failure.
  assertArabicError(await request('/auth/login', {method: 'POST', status: 401, body: {passcode: 'nope'}, auth: false}));
  assertArabicError(await request('/auth/login', {method: 'POST', status: 429, body: {passcode: 'nope'}, auth: false}));

  const response = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({passcode: 'nope'}),
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get('Retry-After')) > 0);
  assertArabicError(await response.json());

  // Even the correct passcode stays blocked until the window ends.
  assertArabicError(await request('/auth/login', {method: 'POST', status: 429, body: {passcode: '1234'}, auth: false}));
  assert.deepEqual(await request('/auth/status', {auth: false}), {protected: true, authenticated: false, weakPasscode: true});
});

test('cloud deployments refuse the default or short passcodes', async () => {
  const saved = {passcode: process.env.LIFE_OS_PASSCODE, alias: process.env.APP_PASSCODE};
  try {
    delete process.env.LIFE_OS_PASSCODE;
    delete process.env.APP_PASSCODE;
    assert.throws(() => assertPasscodePolicy(true), /LIFE_OS_PASSCODE/u);
    process.env.LIFE_OS_PASSCODE = '1234';
    assert.throws(() => assertPasscodePolicy(true), /LIFE_OS_PASSCODE/u);
    process.env.LIFE_OS_PASSCODE = 'short';
    assert.throws(() => assertPasscodePolicy(true), /8/u);
    process.env.LIFE_OS_PASSCODE = 'a-strong-passcode';
    assert.doesNotThrow(() => assertPasscodePolicy(true));
    assert.doesNotThrow(() => assertPasscodePolicy(false));
  } finally {
    if (saved.passcode === undefined) delete process.env.LIFE_OS_PASSCODE; else process.env.LIFE_OS_PASSCODE = saved.passcode;
    if (saved.alias === undefined) delete process.env.APP_PASSCODE; else process.env.APP_PASSCODE = saved.alias;
  }
});

test('daily backups rotate, restore the whole database, and reject unsafe input', async (t) => {
  const {dir, path, get, post, remove} = await fixture(t);
  const task = await post('/tasks', {title: 'قبل النسخة'});
  assert.deepEqual(await get('/backups'), []);

  const created = await post('/backups', {}, 201);
  assert.equal(created.created, true);
  assert.equal(created.backup.counts.tasks, 1);
  assert.equal((await post('/backups', {}, 200)).created, false);

  const [daily] = await get('/backups');
  assert.equal(daily.kind, 'daily');
  assert.match(daily.name, /^life-\d{4}-\d{2}-\d{2}\.sqlite$/u);

  await remove(`/tasks/${task.id}`);
  assert.deepEqual(await get('/tasks'), []);
  const restored = await post(`/backups/${daily.name}/restore`, {}, 200);
  assert.equal(restored.restored, true);
  assert.equal(restored.backup.counts.tasks, 1);
  assert.match(restored.safetyCopy, /^pre-restore-[\w-]+\.sqlite$/u);
  assert.deepEqual((await get('/tasks')).map(({title}) => title), ['قبل النسخة']);
  assert.equal((await get('/backups')).filter(({kind}) => kind === 'pre-restore').length, 1);

  // Unsafe names and invalid files are rejected without touching live data.
  assertArabicError(await post('/backups/..%2F..%2Fsecrets.sqlite/restore', {}, 400));
  assertArabicError(await post('/backups/life-2020-01-01.sqlite/restore', {}, 404));
  await writeFile(join(dir, 'backups', 'life-2020-01-02.sqlite'), 'not a database');
  assertArabicError(await post('/backups/life-2020-01-02.sqlite/restore', {}, 400));
  assert.deepEqual((await get('/tasks')).map(({title}) => title), ['قبل النسخة']);

  // Retention keeps the newest seven daily copies and two safety copies.
  const bytes = await readFile(path);
  for (let day = 1; day <= 9; day += 1) await writeFile(join(dir, 'backups', `life-2020-01-0${day}.sqlite`), bytes);
  await post('/backups', {}, 200);
  const names = (await get('/backups')).filter(({kind}) => kind === 'daily').map(({name}) => name);
  assert.equal(names.length, 7);
  assert.ok(names.includes(daily.name));
});

test('the database carries the query indexes and reports the current schema version', async (t) => {
  const {path} = await fixture(t);
  const {Database} = await initSqlJs();
  const db = new Database(await readFile(path));
  try {
    assert.deepEqual(db.exec('PRAGMA user_version')[0].values, [[4]]);
    const names = db.exec("SELECT name FROM sqlite_master WHERE type = 'index'")[0].values.flat();
    for (const name of ['sessions_ended', 'sessions_date', 'sessions_task', 'tasks_status', 'tasks_completed', 'habit_completions_day', 'notes_updated']) {
      assert.ok(names.includes(name), `missing index ${name}`);
    }
  } finally {
    db.close();
  }
});

test('backup limits are published and the undo copy restores the previous state', async (t) => {
  const {get, post, remove} = await fixture(t);
  assert.deepEqual(await get('/backups/limits'), {daily: 7, safety: 2});

  const task = await post('/tasks', {title: 'مهمة تعود'});
  await post('/backups', {}, 201);
  const [daily] = await get('/backups');
  assert.equal(daily.kind, 'daily');

  await remove(`/tasks/${task.id}`);
  assert.deepEqual(await get('/tasks'), []);
  const restored = await post(`/backups/${daily.name}/restore`, {}, 200);
  assert.deepEqual((await get('/tasks')).map(({title}) => title), ['مهمة تعود']);

  // Undo: the safety copy captured the state right before the restore.
  const list = await get('/backups');
  assert.equal(list[0].kind, 'daily');
  assert.equal(list[1].kind, 'pre-restore');
  assert.equal(list[1].name, restored.safetyCopy);
  assert.deepEqual(list[1].counts, {tasks: 0, notes: 0, habits: 0, sessions: 0});
  await post(`/backups/${restored.safetyCopy}/restore`, {}, 200);
  assert.deepEqual(await get('/tasks'), []);

  // Repeated restores keep at most two safety copies.
  for (let index = 0; index < 3; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5));
    await post(`/backups/${daily.name}/restore`, {}, 200);
  }
  assert.equal((await get('/backups')).filter(({kind}) => kind === 'pre-restore').length, 2);
  assert.equal((await get('/backups')).filter(({kind}) => kind === 'daily').length, 1);
});

test('a corrupt file in the backups folder is listed but never restored', async (t) => {
  const {dir, get, post} = await fixture(t);
  await mkdir(join(dir, 'backups'), {recursive: true});
  await writeFile(join(dir, 'backups', 'life-2020-01-05.sqlite'), 'still not a database');
  const list = await get('/backups');
  const corrupt = list.find(({name}) => name === 'life-2020-01-05.sqlite');
  assert.ok(corrupt, 'corrupt backup should still be listed');
  assert.equal(corrupt.counts, null);
  assert.ok(corrupt.size > 0);
  assertArabicError(await post(`/backups/${corrupt.name}/restore`, {}, 400));
  assert.deepEqual(await get('/tasks'), []);
});

test('backup endpoints stay behind the passcode gate', async (t) => {
  const {request} = await fixture(t);
  assertArabicError(await request('/backups/limits', {status: 401, auth: false}));
  assertArabicError(await request('/backups', {status: 401, auth: false}));
  assertArabicError(await request('/backups/life-2026-12-10.sqlite/restore', {method: 'POST', status: 401, body: {}, auth: false}));
  assert.deepEqual(await request('/backups/limits'), {daily: 7, safety: 2});
});

test('API messages follow Accept-Language without changing the defaults', async (t) => {
  const {request} = await fixture(t);

  // No header (or an unsupported one) keeps Arabic, which is the product default.
  assert.match((await request('/tasks/999', {method: 'PATCH', status: 404, body: {title: 'x'}})).error, /المهمة غير موجودة/u);
  assert.match((await request('/tasks/999', {method: 'PATCH', status: 404, body: {title: 'x'}, lang: 'de-DE'})).error, /المهمة غير موجودة/u);

  assert.match((await request('/tasks/999', {method: 'PATCH', status: 404, body: {title: 'x'}, lang: 'en'})).error, /^Task not found\.$/u);
  assert.match((await request('/tasks/999', {method: 'PATCH', status: 404, body: {title: 'x'}, lang: 'en-US,en;q=0.9'})).error, /^Task not found\.$/u);
  assert.match((await request('/tasks/999', {method: 'PATCH', status: 404, body: {title: 'x'}, lang: 'fr'})).error, /^Tâche introuvable\.$/u);
  assert.match((await request('/notes/999', {method: 'PATCH', status: 404, body: {title: 'x'}, lang: 'fr-FR'})).error, /Note introuvable/u);

  // Field labels are translated inside parameterised validation messages.
  const missingTitle = await request('/tasks', {method: 'POST', status: 400, body: {}, lang: 'en'});
  assert.match(missingTitle.error, /task title/u);
  assert.doesNotMatch(missingTitle.error, /[\u0600-\u06FF]/u);
  const frenchField = await request('/tasks', {method: 'POST', status: 400, body: {title: 'ok', status: 'nope'}, lang: 'fr'});
  assert.match(frenchField.error, /statut de la tâche/u);
  assert.doesNotMatch(frenchField.error, /[\u0600-\u06FF]/u);

  // Auth errors are localised too.
  assert.match((await request('/backups/limits', {status: 401, auth: false, lang: 'fr'})).error, /code d’accès/u);
  assert.match((await request('/backups/limits', {status: 401, auth: false, lang: 'en'})).error, /passcode/u);
});

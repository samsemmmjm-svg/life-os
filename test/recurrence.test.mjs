import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import initSqlJs from 'sql.js';
import {nextDue, recurrences} from '../server/recurrence.mjs';
import {openStore} from '../server/store.mjs';

const SQL = await initSqlJs();

async function withStore(t) {
  const dir = await mkdtemp(join(tmpdir(), 'life-os-repeat-'));
  const path = join(dir, 'life.sqlite');
  const store = await openStore(path);
  t.after(() => store.close());
  return {store, path};
}

const task = (overrides = {}) => ({
  title: 'مراجعة الوارد', details: '', status: 'today', priority: 'medium',
  dueDate: '2026-12-10', completedDate: null, recurrence: 'daily', ...overrides,
});

test('a daily task moves one day and a weekly one seven', () => {
  assert.deepEqual(recurrences, ['none', 'daily', 'weekly', 'monthly']);
  assert.equal(nextDue('2026-12-10', 'daily'), '2026-12-11');
  assert.equal(nextDue('2026-12-31', 'daily'), '2027-01-01', 'the year changes, the day still advances');
  assert.equal(nextDue('2026-12-10', 'weekly'), '2026-12-17', 'the weekday is kept');
});

test('a monthly task keeps its day, or the last day of a shorter month', () => {
  assert.equal(nextDue('2026-12-10', 'monthly'), '2027-01-10');
  assert.equal(nextDue('2026-12-31', 'monthly'), '2027-01-31');
  assert.equal(nextDue('2025-01-31', 'monthly'), '2025-02-28');
  assert.equal(nextDue('2024-01-31', 'monthly'), '2024-02-29', 'leap years keep the 29th');
  assert.equal(nextDue('2026-08-31', 'monthly'), '2026-09-30');
});

test('nothing repeats without a real date or a real repetition', () => {
  assert.equal(nextDue('2026-12-10', 'none'), null);
  assert.equal(nextDue('2026-12-10', 'hourly'), null);
  assert.equal(nextDue('', 'daily'), null);
  assert.equal(nextDue(null, 'daily'), null);
  assert.equal(nextDue('2026-02-30', 'daily'), null, 'a date that does not exist is not advanced');
});

test('finishing a repeating task opens the next occurrence', async (t) => {
  const {store} = await withStore(t);
  const created = store.createTask(task({dueDate: '2026-12-10'}));
  assert.equal(created.recurrence, 'daily');
  assert.equal(created.seriesId, created.id, 'the first occurrence opens the series');

  store.updateTask(created.id, {...created, status: 'done', completedDate: '2026-12-10'});
  const rows = store.listTasks();
  assert.equal(rows.length, 2, 'the finished occurrence stays as history, the next one is added');

  const [next, done] = rows;
  assert.equal(done.id, created.id);
  assert.equal(done.status, 'done');
  assert.equal(next.status, 'today', 'the next occurrence is at hand, not filed away');
  assert.equal(next.dueDate, '2026-12-11');
  assert.equal(next.completedDate, null);
  assert.equal(next.title, created.title);
  assert.equal(next.priority, created.priority);
  assert.equal(next.recurrence, 'daily');
  assert.equal(next.seriesId, created.id, 'both occurrences belong to one series');
});

test('the next occurrence is created once, even if the task is ticked again', async (t) => {
  const {store} = await withStore(t);
  const created = store.createTask(task());
  const done = {...created, status: 'done', completedDate: '2026-12-10'};
  store.updateTask(created.id, done);
  store.updateTask(created.id, {...done, status: 'today', completedDate: null});
  store.updateTask(created.id, done);
  const rows = store.listTasks();
  assert.equal(rows.length, 2, 'reopening and finishing again must not leave a duplicate behind');
  assert.equal(rows.filter((row) => row.dueDate === '2026-12-11').length, 1);
});

test('a task that does not repeat creates nothing', async (t) => {
  const {store} = await withStore(t);
  const created = store.createTask(task({recurrence: 'none'}));
  assert.equal(created.seriesId, null);
  assert.equal(created.recurrence, 'none');
  store.updateTask(created.id, {...created, status: 'done', completedDate: '2026-12-10'});
  assert.equal(store.listTasks().length, 1);
});

test('a backup that already has the new columns is not altered twice', async (t) => {
  const {store, path} = await withStore(t);
  store.createTask(task({recurrence: 'weekly', title: 'تجديد الاشتراك'}));
  store.close();

  // A restore can hand back a file whose version number lags behind its shape.
  const raw = new SQL.Database(await readFile(path));
  try {
    raw.run('PRAGMA user_version = 3;');
  } finally {
    await writeFile(path, Buffer.from(raw.export()));
    raw.close();
  }

  const reopened = await openStore(path);
  t.after(() => reopened.close());
  const tasks = reopened.listTasks();
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].title, 'تجديد الاشتراك');
  assert.equal(tasks[0].recurrence, 'weekly', 'the repetition survives the reopen');
});

test('a database from the previous version keeps its tasks and is upgraded', async (t) => {
  const {store, path} = await withStore(t);
  store.createTask(task({recurrence: 'none', title: 'مهمة قديمة'}));
  store.close();

  // Rewind the file to the shape a 1.3 installation has: no repetition columns.
  const raw = new SQL.Database(await readFile(path));
  try {
    raw.run(`CREATE TABLE old_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, details TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('today', 'upcoming', 'done')),
      priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high')),
      due_date TEXT, completed_date TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      CHECK ((status = 'done') = (completed_date IS NOT NULL))) STRICT;
      INSERT INTO old_tasks (title, details, status, priority, due_date, completed_date, created_at, updated_at)
        SELECT title, details, status, priority, due_date, completed_date, created_at, updated_at FROM tasks;
      DROP TABLE tasks;
      ALTER TABLE old_tasks RENAME TO tasks;
      PRAGMA user_version = 3;`);
  } finally {
    await writeFile(path, Buffer.from(raw.export()));
    raw.close();
  }

  const upgraded = await openStore(path);
  t.after(() => upgraded.close());
  const tasks = upgraded.listTasks();
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].title, 'مهمة قديمة');
  assert.equal(tasks[0].recurrence, 'none', 'an old task simply does not repeat');
  assert.equal(tasks[0].seriesId, null);

  const check = new SQL.Database(await readFile(path));
  try {
    assert.deepEqual(check.exec('PRAGMA user_version')[0].values, [[4]]);
    const columns = check.exec('PRAGMA table_info(tasks)')[0].values.map((row) => row[1]);
    assert.ok(columns.includes('recurrence') && columns.includes('series_id'));
  } finally {
    check.close();
  }
});

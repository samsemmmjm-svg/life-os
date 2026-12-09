import {randomUUID} from 'node:crypto';
import {closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import initSqlJs from 'sql.js';

const schema = `
  CREATE TABLE tasks (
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
  INSERT INTO timer_settings (id, focus_minutes, break_minutes) VALUES (1, 25, 5);
  PRAGMA user_version = 1;
`;

const timestamps = 'created_at AS createdAt, updated_at AS updatedAt';
const taskFields = `id, title, details, status, priority, due_date AS dueDate, completed_date AS completedDate, ${timestamps}`;
const noteFields = `id, title, body, tags, ${timestamps}`;
const habitFields = `id, name, description, ${timestamps}`;
const sessionFields = 'id, kind, minutes, date, ended_at AS endedAt, label';
const settingsFields = 'focus_minutes AS focusMinutes, break_minutes AS breakMinutes';
const now = () => new Date().toISOString();

function writeSnapshot(path, bytes) {
  const temp = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`);
  const fd = openSync(temp, 'wx', 0o600);
  try {
    try {
      writeFileSync(fd, bytes);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    // Rename last: a failed write must leave the previous SQLite file untouched.
    renameSync(temp, path);
  } catch (error) {
    try { unlinkSync(temp); } catch { /* Best-effort cleanup. */ }
    throw error;
  }
}

function shiftDay(day, offset) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function summarizeHabit(habit, asOf, completed = new Set()) {
  const days = Array.from({length: 7}, (_, index) => {
    const date = shiftDay(asOf, index - 6);
    return {date, done: completed.has(date)};
  });
  const doneToday = completed.has(asOf);
  let streak = 0;
  for (let day = doneToday ? asOf : shiftDay(asOf, -1); completed.has(day); day = shiftDay(day, -1)) {
    streak += 1;
  }
  return {...habit, doneToday, streak, days};
}

const parseNote = (row) => row && {...row, tags: JSON.parse(row.tags)};
const taskValues = ({title, details, status, priority, dueDate, completedDate}) => (
  [title, details, status, priority, dueDate, completedDate]
);

export async function openStore(filePath) {
  const SQL = await initSqlJs();
  const path = resolve(filePath);
  mkdirSync(dirname(path), {recursive: true, mode: 0o700});

  let lastGood;
  try {
    lastGood = readFileSync(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  function openDatabase() {
    const database = new SQL.Database(lastGood);
    try {
      database.run('PRAGMA foreign_keys = ON');
      return database;
    } catch (error) {
      database.close();
      throw error;
    }
  }
  let db = openDatabase();

  function query(sql, params = [], limit = Infinity) {
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      const rows = [];
      while (rows.length < limit && statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  }
  const first = (sql, params) => query(sql, params, 1)[0] ?? null;

  function mutate(operation, forceSnapshot = false) {
    // sql.js lives in memory. Keep the transaction and snapshot synchronous so
    // no request can observe a committed change until it is saved to disk.
    db.run('BEGIN IMMEDIATE');
    try {
      const result = operation();
      const changed = forceSnapshot || db.getRowsModified() > 0;
      db.run('COMMIT');
      if (changed) {
        const next = db.export();
        db.run('PRAGMA foreign_keys = ON'); // export() reopens SQLite and resets PRAGMAs.
        writeSnapshot(path, next);
        lastGood = next;
      }
      return result;
    } catch (error) {
      db.close();
      db = openDatabase();
      throw error;
    }
  }

  try {
    const {user_version: version} = first('PRAGMA user_version');
    if (version === 0) mutate(() => db.run(schema), true);
    

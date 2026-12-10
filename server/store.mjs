import {randomUUID} from 'node:crypto';
import {closeSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import initSqlJs from 'sql.js';
import {t} from './i18n.mjs';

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
    label TEXT NOT NULL,
    task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL
  ) STRICT;
  CREATE TABLE timer_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    focus_minutes INTEGER NOT NULL CHECK (focus_minutes BETWEEN 1 AND 180),
    break_minutes INTEGER NOT NULL CHECK (break_minutes BETWEEN 1 AND 60)
  ) STRICT;
  INSERT INTO timer_settings (id, focus_minutes, break_minutes) VALUES (1, 25, 5);
  PRAGMA user_version = 2;
`;

// Version 3 keeps small server-side preferences (the passcode hash and the
// session secret) beside the data, so a first-run setup needs no env editing.
const schemaV2ToV3 = `
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  PRAGMA user_version = 3;
`;

// Version 1 databases only lack the optional link between a session and its task.
const schemaV1ToV2 = `
  ALTER TABLE sessions ADD COLUMN task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;
  PRAGMA user_version = 2;
`;

// Indexes are not part of the stored data, so they are created in place on every
// open without bumping user_version. Older builds ignore them safely.
const indexes = `
  CREATE INDEX IF NOT EXISTS sessions_ended ON sessions(ended_at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS sessions_date ON sessions(date);
  CREATE INDEX IF NOT EXISTS sessions_task ON sessions(task_id);
  CREATE INDEX IF NOT EXISTS tasks_status ON tasks(status);
  CREATE INDEX IF NOT EXISTS tasks_completed ON tasks(completed_date);
  CREATE INDEX IF NOT EXISTS tasks_series ON tasks(series_id, due_date);
  CREATE INDEX IF NOT EXISTS habit_completions_day ON habit_completions(day);
  CREATE INDEX IF NOT EXISTS notes_updated ON notes(updated_at DESC, id DESC);
`;
const indexNames = ['sessions_ended', 'sessions_date', 'sessions_task', 'tasks_status', 'tasks_completed', 'tasks_series', 'habit_completions_day', 'notes_updated'];

const dailyBackup = /^life-\d{4}-\d{2}-\d{2}\.sqlite$/u;
const safetyBackup = /^pre-restore-[0-9A-Za-z-]+\.sqlite$/u;
export const BACKUP_RETENTION = Object.freeze({daily: 7, safety: 2});

import {nextDue} from './recurrence.mjs';

export class InvalidBackupError extends Error {}

const localDayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const stampKey = (date = new Date()) => date.toISOString().replace(/[:.]/gu, '-');

const timestamps = 'created_at AS createdAt, updated_at AS updatedAt';
const taskFields = `id, title, details, status, priority, due_date AS dueDate, completed_date AS completedDate, recurrence, series_id AS seriesId, ${timestamps}`;
const noteFields = `id, title, body, tags, ${timestamps}`;
const habitFields = `id, name, description, ${timestamps}`;
const sessionFields = 'id, kind, minutes, date, ended_at AS endedAt, label, task_id AS taskId';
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
const taskValues = ({title, details, status, priority, dueDate, completedDate, recurrence = 'none'}) => (
  [title, details, status, priority, dueDate, completedDate, recurrence]
);

export async function openStore(filePath) {
  const SQL = await initSqlJs();
  const path = resolve(filePath);
  const backupDir = join(dirname(path), 'backups');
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
    db.run('BEGIN IMMEDIATE');
    try {
      const result = operation();
      const changed = forceSnapshot || db.getRowsModified() > 0;
      db.run('COMMIT');
      if (changed) {
        const next = db.export();
        db.run('PRAGMA foreign_keys = ON');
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

  function missingIndexes() {
    const present = new Set(query("SELECT name FROM sqlite_master WHERE type = 'index'").map(({name}) => name));
    return indexNames.some((name) => !present.has(name));
  }

  // Version 4 lets a task repeat: old rows keep 'none', so nothing that reads a
  // task has to change, and the series id groups the occurrences of one routine.
  // Each column is added only when it is missing, because a restored backup can
  // carry a newer shape than its own version number claims.
  function upgradeToV4() {
    const columns = new Set(query('PRAGMA table_info(tasks)').map(({name}) => name));
    mutate(() => {
      if (!columns.has('recurrence')) db.run("ALTER TABLE tasks ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly'))");
      if (!columns.has('series_id')) db.run('ALTER TABLE tasks ADD COLUMN series_id INTEGER');
      db.run('PRAGMA user_version = 4');
    }, true);
  }

  function prepareSchema() {
    const {user_version: version} = first('PRAGMA user_version');
    if (version === 0) {
      mutate(() => db.run(schema), true);
      mutate(() => db.run(schemaV2ToV3), true);
      upgradeToV4();
    } else if (version === 1) {
      mutate(() => db.run(schemaV1ToV2), true);
      mutate(() => db.run(schemaV2ToV3), true);
      upgradeToV4();
    } else if (version === 2) {
      mutate(() => db.run(schemaV2ToV3), true);
      upgradeToV4();
    } else if (version === 3) {
      upgradeToV4();
    } else if (version !== 4) throw new Error(t('error.schemaVersion'));
    if (missingIndexes()) mutate(() => db.run(indexes), true);
  }

  try {
    prepareSchema();
  } catch (error) {
    db.close();
    throw error;
  }

  function backupFiles() {
    try {
      return readdirSync(backupDir);
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  function pruneBackups() {
    const names = backupFiles();
    const stale = (pattern, keep) => names.filter((name) => pattern.test(name)).sort().reverse().slice(keep);
    for (const name of [...stale(dailyBackup, BACKUP_RETENTION.daily), ...stale(safetyBackup, BACKUP_RETENTION.safety)]) {
      try { unlinkSync(join(backupDir, name)); } catch { /* Another cleanup already removed it. */ }
    }
  }

  function backupPath(name) {
    if (typeof name !== 'string' || (!dailyBackup.test(name) && !safetyBackup.test(name))) {
      throw new InvalidBackupError(t('error.backupNameInvalid'));
    }
    return join(backupDir, name);
  }

  function inspectBackup(bytes) {
    let copy;
    try {
      copy = new SQL.Database(bytes);
    } catch {
      throw new InvalidBackupError(t('error.backupNotSqlite'));
    }
    try {
      const integrity = copy.exec('PRAGMA integrity_check')[0]?.values?.[0]?.[0];
      if (integrity !== 'ok') throw new InvalidBackupError(t('error.backupCorrupt'));
      const version = copy.exec('PRAGMA user_version')[0]?.values?.[0]?.[0];
      if (![1, 2, 3, 4].includes(version)) throw new InvalidBackupError(t('error.backupVersionUnsupported'));
      const tables = new Set((copy.exec("SELECT name FROM sqlite_master WHERE type = 'table'")[0]?.values ?? []).map(([name]) => name));
      for (const table of ['tasks', 'notes', 'habits', 'habit_completions', 'sessions', 'timer_settings']) {
        if (!tables.has(table)) throw new InvalidBackupError(t('error.backupSchema'));
      }
      return version;
    } catch (error) {
      if (error instanceof InvalidBackupError) throw error;
      throw new InvalidBackupError(t('error.backupNotSqlite'));
    } finally {
      copy.close();
    }
  }

  function describeBackup(name) {
    const file = join(backupDir, name);
    let stats;
    try {
      stats = statSync(file);
    } catch {
      return null;
    }
    let counts = null;
    try {
      const copy = new SQL.Database(readFileSync(file));
      try {
        const count = (table) => copy.exec(`SELECT COUNT(*) FROM ${table}`)[0]?.values?.[0]?.[0] ?? 0;
        counts = {tasks: count('tasks'), notes: count('notes'), habits: count('habits'), sessions: count('sessions')};
      } finally {
        copy.close();
      }
    } catch {
      counts = null;
    }
    const daily = /^life-(\d{4}-\d{2}-\d{2})\.sqlite$/u.exec(name);
    return {
      name,
      kind: daily ? 'daily' : 'pre-restore',
      date: daily?.[1] ?? stats.mtime.toISOString().slice(0, 10),
      size: stats.size,
      createdAt: stats.mtime.toISOString(),
      counts,
    };
  }

  const getHabit = (id) => first(`SELECT ${habitFields} FROM habits WHERE id = ?`, [id]);
  function habitAt(habit, asOf) {
    if (!habit) return null;
    const rows = query('SELECT day FROM habit_completions WHERE habit_id = ? AND day <= ?', [habit.id, asOf]);
    return summarizeHabit(habit, asOf, new Set(rows.map(({day}) => day)));
  }

  // A repeating task is never closed for good: finishing it opens the next
  // occurrence. The series id plus the due date make this idempotent, so
  // re-ticking a reopened task, or retrying an interrupted request, cannot
  // leave two copies of the same occurrence behind.
  function spawnNext(prior, saved) {
    if (saved.recurrence === 'none') return null;
    if (saved.status !== 'done' || prior?.status === 'done') return null;
    const due = nextDue(saved.dueDate ?? saved.completedDate, saved.recurrence);
    if (!due) return null;
    const series = saved.seriesId ?? saved.id;
    if (saved.seriesId === null) db.run('UPDATE tasks SET series_id = ? WHERE id = ?', [series, saved.id]);
    if (first('SELECT id FROM tasks WHERE series_id = ? AND due_date = ?', [series, due])) return null;
    const stamp = now();
    return first(`INSERT INTO tasks (title, details, status, priority, due_date, completed_date, recurrence, series_id, created_at, updated_at)
      VALUES (?, ?, 'today', ?, ?, NULL, ?, ?, ?, ?) RETURNING ${taskFields}`,
    [saved.title, saved.details, saved.priority, due, saved.recurrence, series, stamp, stamp]);
  }

  return {
    getSetting: (key) => first('SELECT value FROM settings WHERE key = ?', [key])?.value ?? null,
    setSetting: (key, value) => mutate(() => db.run(`INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [key, String(value)])),
    listTasks: () => query(`SELECT ${taskFields} FROM tasks ORDER BY id DESC`),
    getTask: (id) => first(`SELECT ${taskFields} FROM tasks WHERE id = ?`, [id]),
    createTask(task) {
      const stamp = now();
      return mutate(() => {
        const created = first(`INSERT INTO tasks (title, details, status, priority, due_date, completed_date, recurrence, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${taskFields}`, [...taskValues(task), stamp, stamp]);
        // The first occurrence is its own series, so the whole routine shares one id.
        if (created?.recurrence !== 'none') {
          db.run('UPDATE tasks SET series_id = ? WHERE id = ?', [created.id, created.id]);
          return first(`SELECT ${taskFields} FROM tasks WHERE id = ?`, [created.id]);
        }
        return created;
      });
    },
    updateTask(id, task) {
      return mutate(() => {
        const prior = first(`SELECT ${taskFields} FROM tasks WHERE id = ?`, [id]);
        const saved = first(`UPDATE tasks SET title = ?, details = ?, status = ?, priority = ?, due_date = ?, completed_date = ?, recurrence = ?, updated_at = ?
          WHERE id = ? RETURNING ${taskFields}`, [...taskValues(task), now(), id]);
        if (saved) spawnNext(prior, saved);
        return saved;
      });
    },
    deleteTask: (id) => mutate(() => first('DELETE FROM tasks WHERE id = ? RETURNING id', [id])),

    listNotes(q = '') {
      return query(`SELECT ${noteFields} FROM notes
        WHERE ?1 = '' OR instr(lower(title), lower(?1)) > 0 OR instr(lower(body), lower(?1)) > 0
          OR EXISTS (SELECT 1 FROM json_each(notes.tags) AS tag WHERE instr(lower(tag.value), lower(?1)) > 0)
        ORDER BY updated_at DESC, id DESC`, [q]).map(parseNote);
    },
    getNote: (id) => parseNote(first(`SELECT ${noteFields} FROM notes WHERE id = ?`, [id])),
    createNote({title, body, tags}) {
      const stamp = now();
      return mutate(() => parseNote(first(`INSERT INTO notes (title, body, tags, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?) RETURNING ${noteFields}`, [title, body, JSON.stringify(tags), stamp, stamp])));
    },
    updateNote(id, {title, body, tags}) {
      return mutate(() => parseNote(first(`UPDATE notes SET title = ?, body = ?, tags = ?, updated_at = ?
        WHERE id = ? RETURNING ${noteFields}`, [title, body, JSON.stringify(tags), now(), id])));
    },
    deleteNote: (id) => mutate(() => first('DELETE FROM notes WHERE id = ? RETURNING id', [id])),

    listHabits(asOf) {
      const completions = new Map();
      for (const {habitId, day} of query('SELECT habit_id AS habitId, day FROM habit_completions WHERE day <= ?', [asOf])) {
        if (!completions.has(habitId)) completions.set(habitId, new Set());
        completions.get(habitId).add(day);
      }
      return query(`SELECT ${habitFields} FROM habits ORDER BY id ASC`).map((habit) => summarizeHabit(habit, asOf, completions.get(habit.id)));
    },
    getHabit,
    createHabit({name, description}, asOf) {
      const stamp = now();
      return mutate(() => habitAt(first(`INSERT INTO habits (name, description, created_at, updated_at)
        VALUES (?, ?, ?, ?) RETURNING ${habitFields}`, [name, description, stamp, stamp]), asOf));
    },
    updateHabit(id, {name, description}, asOf) {
      return mutate(() => habitAt(first(`UPDATE habits SET name = ?, description = ?, updated_at = ?
        WHERE id = ? RETURNING ${habitFields}`, [name, description, now(), id]), asOf));
    },
    deleteHabit: (id) => mutate(() => first('DELETE FROM habits WHERE id = ? RETURNING id', [id])),
    setCompletion(id, day, done, asOf) {
      const habit = getHabit(id);
      if (!habit) return null;
      return mutate(() => {
        if (done) {
          db.run('INSERT INTO habit_completions (habit_id, day) VALUES (?, ?) ON CONFLICT DO NOTHING', [id, day]);
        } else {
          db.run('DELETE FROM habit_completions WHERE habit_id = ? AND day = ?', [id, day]);
        }
        return habitAt(habit, asOf);
      });
    },

    listSessions: () => query(`SELECT ${sessionFields} FROM sessions ORDER BY ended_at DESC, id DESC`),
    getSession: (id) => first(`SELECT ${sessionFields} FROM sessions WHERE id = ?`, [id]),
    createSession({id, kind, minutes, date, endedAt, label, taskId}) {
      const saved = first(`SELECT ${sessionFields} FROM sessions WHERE id = ?`, [id]);
      if (saved) return {session: saved, created: false};
      // Queued sessions may arrive after their task was deleted; keep the session unlinked instead of failing.
      const linked = taskId === null ? null : first('SELECT id FROM tasks WHERE id = ?', [taskId])?.id ?? null;
      const session = mutate(() => first(`INSERT INTO sessions (id, kind, minutes, date, ended_at, label, task_id)
        VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING ${sessionFields}`, [id, kind, minutes, date, endedAt, label, linked]));
      return {session, created: true};
    },
    updateSession: (id, {label, taskId}) => mutate(() => first(`UPDATE sessions SET label = ?, task_id = ? WHERE id = ? RETURNING ${sessionFields}`, [label, taskId, id])),
    deleteSession: (id) => mutate(() => first('DELETE FROM sessions WHERE id = ? RETURNING id', [id])),

    /** Snapshot taken right before a destructive import, so it can be walked back. */
    createSafetyCopy() {
      mkdirSync(backupDir, {recursive: true, mode: 0o700});
      const name = `pre-restore-${stampKey()}.sqlite`;
      writeSnapshot(join(backupDir, name), lastGood ?? db.export());
      pruneBackups();
      return {name};
    },
    createBackup({force = false} = {}) {
      mkdirSync(backupDir, {recursive: true, mode: 0o700});
      const name = `life-${localDayKey()}.sqlite`;
      const exists = backupFiles().includes(name);
      const created = force || !exists;
      if (created) writeSnapshot(join(backupDir, name), lastGood ?? db.export());
      pruneBackups();
      return {created, backup: describeBackup(name)};
    },
    listBackups() {
      const rank = (name) => dailyBackup.test(name) ? 0 : 1;
      return backupFiles()
        .filter((name) => dailyBackup.test(name) || safetyBackup.test(name))
        .sort((a, b) => rank(a) - rank(b) || b.localeCompare(a))
        .map(describeBackup)
        .filter(Boolean);
    },
    restoreBackup(name) {
      const file = backupPath(name);
      let bytes;
      try {
        bytes = readFileSync(file);
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
      const version = inspectBackup(bytes);
      const previous = lastGood ?? db.export();
      // The lock belongs to this device, not to the backup: restoring a file made
      // before the passcode existed must not silently reopen the app with 1234.
      const deviceSettings = query('SELECT key, value FROM settings');
      mkdirSync(backupDir, {recursive: true, mode: 0o700});
      const safetyCopy = `pre-restore-${stampKey()}.sqlite`;
      writeSnapshot(join(backupDir, safetyCopy), previous);
      db.close();
      try {
        writeSnapshot(path, bytes);
        lastGood = bytes;
        db = openDatabase();
        prepareSchema();
        for (const {key, value} of deviceSettings) {
          db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
        }
        lastGood = db.export();
        writeSnapshot(path, lastGood);
      } catch (error) {
        try { writeSnapshot(path, previous); } catch { /* Keep the in-memory copy anyway. */ }
        lastGood = previous;
        try { db = openDatabase(); } catch { /* The next request retries the open. */ }
        throw error;
      }
      pruneBackups();
      return {restored: true, safetyCopy, version, backup: describeBackup(name)};
    },

    getTimerSettings: () => first(`SELECT ${settingsFields} FROM timer_settings WHERE id = 1`),
    updateTimerSettings: ({focusMinutes, breakMinutes}) => mutate(() => first(`UPDATE timer_settings
      SET focus_minutes = ?, break_minutes = ? WHERE id = 1 RETURNING ${settingsFields}`, [focusMinutes, breakMinutes])),

    exportBackup() {
      const tasks = query(`SELECT id, title, details, status, priority, due_date AS dueDate, completed_date AS completedDate, created_at AS createdAt, updated_at AS updatedAt FROM tasks ORDER BY id ASC`);
      const notes = query(`SELECT id, title, body, tags, created_at AS createdAt, updated_at AS updatedAt FROM notes ORDER BY id ASC`).map(parseNote);
      const habits = query(`SELECT id, name, description, created_at AS createdAt, updated_at AS updatedAt FROM habits ORDER BY id ASC`);
      const habitCompletions = query(`SELECT habit_id AS habitId, day FROM habit_completions ORDER BY habit_id ASC, day ASC`);
      const sessions = query(`SELECT id, kind, minutes, date, ended_at AS endedAt, label, task_id AS taskId FROM sessions ORDER BY ended_at ASC, id ASC`);
      const timerSettings = first(`SELECT focus_minutes AS focusMinutes, break_minutes AS breakMinutes FROM timer_settings WHERE id = 1`) ?? {focusMinutes: 25, breakMinutes: 5};
      return {
        version: 2,
        exportedAt: now(),
        data: {tasks, notes, habits, habitCompletions, sessions, timerSettings},
      };
    },

    importBackup(rawPayload, asOf) {
      const source = rawPayload?.data && typeof rawPayload.data === 'object' ? rawPayload.data : rawPayload;
      if (!source || typeof source !== 'object') {
        throw new Error(t('error.backupFormat'));
      }

      const tasks = Array.isArray(source.tasks) ? source.tasks : [];
      const notes = Array.isArray(source.notes) ? source.notes : [];
      const habits = Array.isArray(source.habits) ? source.habits : [];
      const habitCompletions = Array.isArray(source.habitCompletions) ? source.habitCompletions : [];
      const sessions = Array.isArray(source.sessions) ? source.sessions : [];
      const rawSettings = source.timerSettings && typeof source.timerSettings === 'object' ? source.timerSettings : {};
      const focusMinutes = Number.isInteger(rawSettings.focusMinutes) ? rawSettings.focusMinutes : 25;
      const breakMinutes = Number.isInteger(rawSettings.breakMinutes) ? rawSettings.breakMinutes : 5;

      return mutate(() => {
        db.run('DELETE FROM habit_completions');
        db.run('DELETE FROM habits');
        db.run('DELETE FROM tasks');
        db.run('DELETE FROM notes');
        db.run('DELETE FROM sessions');

        const habitIdMap = new Map();
        const taskIdMap = new Map();
        for (const habit of habits) {
          const name = String(habit?.name ?? '').trim();
          if (!name) continue;
          const description = String(habit?.description ?? '');
          const createdAt = String(habit?.createdAt || now());
          const updatedAt = String(habit?.updatedAt || createdAt);
          const inserted = first(
            'INSERT INTO habits (name, description, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id',
            [name, description, createdAt, updatedAt]
          );
          if (habit?.id !== undefined && inserted?.id !== undefined) {
            habitIdMap.set(habit.id, inserted.id);
          }
        }

        const completionPairs = new Set();
        for (const item of habitCompletions) {
          const mappedHabitId = habitIdMap.get(item?.habitId);
          const day = String(item?.day ?? '').trim();
          if (!mappedHabitId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
          const key = `${mappedHabitId}:${day}`;
          if (completionPairs.has(key)) continue;
          completionPairs.add(key);
          db.run('INSERT INTO habit_completions (habit_id, day) VALUES (?, ?) ON CONFLICT DO NOTHING', [mappedHabitId, day]);
        }

        for (const task of tasks) {
          const title = String(task?.title ?? '').trim();
          if (!title) continue;
          const details = String(task?.details ?? '');
          const status = ['today', 'upcoming', 'done'].includes(task?.status) ? task.status : 'today';
          const priority = ['low', 'medium', 'high'].includes(task?.priority) ? task.priority : 'medium';
          const dueDate = task?.dueDate ? String(task.dueDate) : null;
          const completedDate = status === 'done' ? String(task?.completedDate || asOf) : null;
          const createdAt = String(task?.createdAt || now());
          const updatedAt = String(task?.updatedAt || createdAt);
          const inserted = first(
            'INSERT INTO tasks (title, details, status, priority, due_date, completed_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
            [title, details, status, priority, dueDate, completedDate, createdAt, updatedAt]
          );
          if (task?.id !== undefined && inserted?.id !== undefined) {
            taskIdMap.set(task.id, inserted.id);
          }
        }

        for (const note of notes) {
          const title = String(note?.title ?? '').trim();
          const body = String(note?.body ?? '');
          if (!title && !body) continue;
          const tags = Array.isArray(note?.tags) ? note.tags.map((t) => String(t).trim()).filter(Boolean) : [];
          const createdAt = String(note?.createdAt || now());
          const updatedAt = String(note?.updatedAt || createdAt);
          db.run(
            'INSERT INTO notes (title, body, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
            [title || t('fallback.untitled'), body, JSON.stringify(tags), createdAt, updatedAt]
          );
        }

        for (const session of sessions) {
          const kind = session?.kind === 'break' ? 'break' : 'focus';
          const maxMin = kind === 'focus' ? 180 : 60;
          const rawMin = Number(session?.minutes);
          const minutes = Number.isInteger(rawMin) && rawMin >= 1 && rawMin <= maxMin ? rawMin : (kind === 'focus' ? 25 : 5);
          const date = /^\d{4}-\d{2}-\d{2}$/.test(String(session?.date ?? '')) ? String(session.date) : asOf;
          const endedAt = String(session?.endedAt || now());
          const label = String(session?.label ?? '');
          const id = String(session?.id || randomUUID());
          const taskId = session?.taskId === null || session?.taskId === undefined ? null : taskIdMap.get(session.taskId) ?? null;
          db.run(
            'INSERT OR IGNORE INTO sessions (id, kind, minutes, date, ended_at, label, task_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [id, kind, minutes, date, endedAt, label, taskId]
          );
        }

        const safeFocus = focusMinutes >= 1 && focusMinutes <= 180 ? focusMinutes : 25;
        const safeBreak = breakMinutes >= 1 && breakMinutes <= 60 ? breakMinutes : 5;
        db.run('UPDATE timer_settings SET focus_minutes = ?, break_minutes = ? WHERE id = 1', [safeFocus, safeBreak]);

        return {
          tasksCount: first('SELECT COUNT(*) AS count FROM tasks')?.count ?? 0,
          notesCount: first('SELECT COUNT(*) AS count FROM notes')?.count ?? 0,
          habitsCount: first('SELECT COUNT(*) AS count FROM habits')?.count ?? 0,
          sessionsCount: first('SELECT COUNT(*) AS count FROM sessions')?.count ?? 0,
        };
      }, true);
    },

    close() {
      db.close();
      lastGood = undefined;
    },
  };
}

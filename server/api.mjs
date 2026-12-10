import {createHmac, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';
import {Router} from 'express';
import {t, translate} from './i18n.mjs';
import {BACKUP_RETENTION, InvalidBackupError} from './store.mjs';
import {recurrences} from './recurrence.mjs';

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const taskMissing = 'error.taskNotFound';
const noteMissing = 'error.noteNotFound';
const habitMissing = 'error.habitNotFound';
const sessionMissing = 'error.sessionNotFound';
const sessionTaskMissing = 'error.sessionTaskNotFound';
const bad = (key, params) => { throw new ApiError(400, t(key, params)); };
const pick = (input, key, fallback) => Object.hasOwn(input, key) ? input[key] : fallback;

function found(result, message) {
  if (!result) throw new ApiError(404, t(message));
  return result;
}

function objectBody(req) {
  const {body} = req;
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('error.bodyObject');
  return body;
}

function text(value, field, max, {trim = false, required = false} = {}) {
  if (typeof value !== 'string' || value.includes('\0') || !value.isWellFormed()) bad('error.textInvalid', {field: t(field)});
  if (value.length > max) bad('error.textTooLong', {field: t(field), max});
  const result = trim ? value.trim() : value;
  if (required && !result.trim()) bad('error.textRequired', {field: t(field)});
  return result;
}

function choice(value, options, field) {
  if (!options.includes(value)) bad('error.choice', {field: t(field)});
  return value;
}

function minutes(value, max, field) {
  if (!Number.isInteger(value) || value < 1 || value > max) bad('error.minutes', {max, field: t(field)});
  return value;
}

function numericId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1 || String(id) !== value) bad('error.idInvalid');
  return id;
}

function sessionId(value) {
  const id = text(value, 'field.sessionId', 128, {required: true});
  if (/[\u0000-\u001f\u007f]/u.test(id) || id === '.' || id === '..') bad('error.sessionIdInvalid');
  return id;
}

function localDay() {
  const now = new Date();
  return `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function isDay(value) {
  if (typeof value !== 'string' || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/u.test(value) || value.startsWith('0000')) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function day(value, field) {
  if (!isDay(value)) bad('error.date', {field: t(field)});
  return value;
}

function viewDay(req, fallback = localDay()) {
  const date = req.query.date === undefined ? fallback : day(req.query.date, 'field.viewDate');
  if (date < '0001-01-07') bad('error.viewDateRange');
  return date;
}

function sessionEnd(value) {
  const message = 'error.sessionEnd';
  if (typeof value !== 'string' || value.length > 29 ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/u.test(value) ||
      !isDay(value.slice(0, 10))) bad(message);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) bad(message);
  const timestamp = date.toISOString();
  if (!isDay(timestamp.slice(0, 10))) bad(message);
  return timestamp;
}

function taskInput(input, prior) {
  const title = text(pick(input, 'title', prior?.title), 'field.taskTitle', 120, {required: true, trim: true});
  const details = text(pick(input, 'details', prior?.details ?? ''), 'field.taskDetails', 2000);
  const status = choice(pick(input, 'status', prior?.status ?? 'today'), ['today', 'upcoming', 'done'], 'field.taskStatus');
  const priority = choice(pick(input, 'priority', prior?.priority ?? 'medium'), ['low', 'medium', 'high'], 'field.priority');
  const due = pick(input, 'dueDate', prior?.dueDate ?? null);
  const dueDate = due === null ? null : day(due, 'field.dueDate');
  const completionDay = Object.hasOwn(input, 'date') ? day(input.date, 'field.completionDate') : localDay();
  const completedDate = status === 'done' ? prior?.completedDate ?? completionDay : null;
  const recurrence = choice(pick(input, 'recurrence', prior?.recurrence ?? 'none'), [...recurrences], 'field.taskRecurrence');
  return {title, details, status, priority, dueDate, completedDate, recurrence};
}

function noteInput(input, prior) {
  let title = text(pick(input, 'title', prior?.title ?? ''), 'field.noteTitle', 120, {trim: true});
  const body = text(pick(input, 'body', prior?.body ?? ''), 'field.noteBody', 12000);
  if (!title) {
    const firstLine = body.trim().split(/[\r\n]/u, 1)[0];
    if (!firstLine) bad('error.noteContentRequired');
    title = firstLine.slice(0, 120).replace(/[\uD800-\uDBFF]$/u, '').trimEnd();
  }
  const rawTags = pick(input, 'tags', prior?.tags ?? []);
  if (!Array.isArray(rawTags) || rawTags.length > 125) bad('error.tags');
  const tags = [...new Set(rawTags.map((value) => text(value, 'field.tag', 250, {required: true, trim: true})))];
  return {title, body, tags};
}

function habitInput(input, prior) {
  return {
    name: text(pick(input, 'name', prior?.name), 'field.habitName', 100, {required: true, trim: true}),
    description: text(pick(input, 'description', prior?.description ?? ''), 'field.habitDescription', 1000),
  };
}

const sessionLabel = (value) => text(value, 'field.sessionLabel', 120, {trim: true});

function taskReference(value) {
  if (value === null) return null;
  if (!Number.isSafeInteger(value) || value < 1) bad('error.taskReference');
  return value;
}

function sessionInput(input) {
  const kind = choice(input.kind, ['focus', 'break'], 'field.sessionKind');
  return {
    id: sessionId(input.id),
    kind,
    minutes: minutes(input.minutes, kind === 'focus' ? 180 : 60, 'field.sessionMinutes'),
    date: day(input.date, 'field.sessionDate'),
    endedAt: sessionEnd(input.endedAt),
    label: sessionLabel(pick(input, 'label', '')),
    taskId: Object.hasOwn(input, 'taskId') ? taskReference(input.taskId) : null,
  };
}

const DEFAULT_PASSCODE = '1234';
const MIN_CLOUD_PASSCODE = 8;
const LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60_000;

export function resolvePasscode() {
  const envCode = process.env.LIFE_OS_PASSCODE ?? process.env.APP_PASSCODE;
  if (typeof envCode === 'string' && envCode.trim().length > 0) {
    return envCode.trim();
  }
  return DEFAULT_PASSCODE;
}

export const isWeakPasscode = (passcode = resolvePasscode()) => passcode === DEFAULT_PASSCODE || passcode.length < MIN_CLOUD_PASSCODE;

/** Cloud deployments must never fall back to the shared default passcode. */
export function assertPasscodePolicy(cloud = process.env.CLOUD_DEPLOY === '1') {
  if (!cloud) return;
  const passcode = resolvePasscode();
  if (passcode === DEFAULT_PASSCODE) {
    throw new Error(translate('ar', 'boot.cloudPasscode'));
  }
  if (passcode.length < MIN_CLOUD_PASSCODE) {
    throw new Error(translate('ar', 'boot.cloudPasscodeLength', {min: MIN_CLOUD_PASSCODE}));
  }
}

const passcodeSetting = 'passcodeHash';
const secretSetting = 'sessionSecret';

/** scrypt keeps a first-run passcode safe at rest; the salt travels with the hash. */
function hashPasscode(code) {
  const salt = randomBytes(16).toString('hex');
  return JSON.stringify({salt, hash: scryptSync(String(code), salt, 32).toString('hex')});
}

function storedPasscodeMatches(code, stored) {
  try {
    const parsed = JSON.parse(stored);
    if (!parsed?.salt || !parsed?.hash) return false;
    return equalSecret(scryptSync(String(code), parsed.salt, 32).toString('hex'), parsed.hash);
  } catch {
    return false;
  }
}

/**
 * Effective auth for the current request. Precedence is deliberate and visible:
 * an explicit `LIFE_OS_PASSCODE` always wins (operators keep control), otherwise
 * the passcode saved from the app, otherwise the shared default.
 */
export function authState(store, envCode = resolvePasscode()) {
  const stored = store?.getSetting?.(passcodeSetting) ?? null;
  const envExplicit = envCode !== DEFAULT_PASSCODE;
  const secret = process.env.LIFE_OS_SESSION_SECRET
    || store?.getSetting?.(secretSetting)
    || `${envCode}:life-os-session-key`;
  return {
    mode: envExplicit ? 'env' : stored ? 'stored' : 'default',
    weak: !envExplicit && !stored,
    secret,
    check: (code) => envExplicit
      ? equalSecret(code, envCode)
      : stored ? storedPasscodeMatches(code, stored) : equalSecret(code, DEFAULT_PASSCODE),
  };
}

const positive = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 1 ? Math.floor(number) : fallback;
};

function createToken(secret) {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({exp}), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token, secret) {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof parsed?.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function equalSecret(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function extractToken(req) {
  const auth = req.get('Authorization') || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return '';
}

export function createApiRouter(store, options = {}) {
  const router = Router();
  const envPasscode = options.envPasscode ?? resolvePasscode();
  const auth = () => authState(store, envPasscode);
  const maxAttempts = positive(options.loginAttempts ?? process.env.LIFE_OS_LOGIN_MAX_ATTEMPTS, LOGIN_ATTEMPTS);
  const windowMs = positive(options.loginWindowMs ?? process.env.LIFE_OS_LOGIN_WINDOW_MS, LOGIN_WINDOW_MS);
  const failures = new Map();

  const blocked = (res, until) => {
    const seconds = Math.max(1, Math.ceil((until - Date.now()) / 1000));
    res.set('Retry-After', String(seconds));
    throw new ApiError(429, t('error.tooMany', {seconds}));
  };

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/auth/status', (req, res) => {
    const token = extractToken(req);
    const state = auth();
    res.json({
      protected: true,
      authenticated: verifyToken(token, state.secret),
      weakPasscode: state.weak,
    });
  });

  router.post('/auth/login', (req, res) => {
    const client = req.ip || req.socket?.remoteAddress || 'unknown';
    const nowMs = Date.now();
    const attempt = failures.get(client);
    if (attempt?.blockedUntil && attempt.blockedUntil > nowMs) blocked(res, attempt.blockedUntil);
    if (attempt && (attempt.blockedUntil || nowMs - attempt.firstAt > windowMs)) failures.delete(client);
    if (failures.size > 500) {
      for (const [key, value] of failures) {
        if (!value.blockedUntil || value.blockedUntil <= nowMs) failures.delete(key);
      }
    }

    const body = objectBody(req);
    const inputCode = text(body.passcode, 'field.passcode', 128, {required: true});
    const state = auth();
    if (!state.check(inputCode)) {
      const record = failures.get(client) ?? {count: 0, firstAt: nowMs};
      record.count += 1;
      if (record.count >= maxAttempts) record.blockedUntil = nowMs + windowMs;
      failures.set(client, record);
      if (record.blockedUntil) blocked(res, record.blockedUntil);
      throw new ApiError(401, t('error.passcodeWrong'));
    }
    failures.delete(client);
    const token = createToken(auth().secret);
    res.json({
      authenticated: true,
      token,
    });
  });

  router.post('/auth/logout', (_req, res) => {
    res.json({authenticated: false});
  });

  router.use((req, _res, next) => {
    if (req.path === '/auth/status' || req.path === '/auth/login' || req.path === '/auth/logout') {
      return next();
    }
    const token = extractToken(req);
    if (!verifyToken(token, auth().secret)) {
      throw new ApiError(401, t('error.authRequired'));
    }
    next();
  });

  // M4: a first-run passcode can be set from the app, so self-hosting needs no
  // env editing. The env passcode, when set, stays the only source of truth.
  router.post('/auth/passcode', (req, res) => {
    const state = auth();
    const body = objectBody(req);
    const current = text(body.current, 'field.passcode', 128, {required: true});
    const next = text(body.next, 'field.passcode', 128, {required: true});
    if (!state.check(current)) throw new ApiError(401, t('error.passcodeWrong'));
    if (state.mode === 'env') throw new ApiError(409, t('error.passcodeEnvSet'));
    if (next.length < MIN_CLOUD_PASSCODE) throw new ApiError(400, t('error.passcodeTooShort', {min: MIN_CLOUD_PASSCODE}));
    if (equalSecret(next, DEFAULT_PASSCODE)) throw new ApiError(400, t('error.passcodeDefault'));
    if (equalSecret(next, current)) throw new ApiError(400, t('error.passcodeUnchanged'));
    store.setSetting(passcodeSetting, hashPasscode(next));
    if (!process.env.LIFE_OS_SESSION_SECRET && !store.getSetting(secretSetting)) {
      // A fresh secret retires every older session, as changing a password should.
      store.setSetting(secretSetting, randomBytes(32).toString('hex'));
    }
    res.json({changed: true});
  });

  router.get('/bootstrap', (req, res) => {
    const date = viewDay(req);
    res.json({
      tasks: store.listTasks(),
      notes: store.listNotes(),
      habits: store.listHabits(date),
      sessions: store.listSessions(),
      timerSettings: store.getTimerSettings(),
    });
  });

  router.get('/backup/export', (_req, res) => {
    res.json(store.exportBackup());
  });

  router.post('/backup/import', (req, res) => {
    const body = objectBody(req);
    const asOf = viewDay(req);
    // A6: a safety copy is written before anything is replaced; the import itself
    // runs in a transaction, so a failure leaves the data untouched.
    const safety = store.createSafetyCopy();
    const summary = store.importBackup(body, asOf);
    res.json({
      imported: true,
      summary,
      safetyCopy: safety.name,
    });
  });

  router.get('/backups', (_req, res) => res.json(store.listBackups()));
  router.get('/backups/limits', (_req, res) => res.json(BACKUP_RETENTION));
  router.post('/backups', (req, res) => {
    objectBody(req);
    const result = store.createBackup();
    res.status(result.created ? 201 : 200).json(result);
  });
  router.post('/backups/:name/restore', (req, res) => {
    objectBody(req);
    let result;
    try {
      result = store.restoreBackup(req.params.name);
    } catch (error) {
      if (error instanceof InvalidBackupError) throw new ApiError(400, error.message);
      throw error;
    }
    res.json(found(result, 'error.backupNotFound'));
  });

  const remove = (parseId, deleteRow, missing) => (req, res) => {
    found(deleteRow(parseId(req.params.id)), missing);
    res.status(204).end();
  };

  router.get('/tasks', (_req, res) => res.json(store.listTasks()));
  router.post('/tasks', (req, res) => res.status(201).json(store.createTask(taskInput(objectBody(req)))));
  router.patch('/tasks/:id', (req, res) => {
    const id = numericId(req.params.id);
    const task = found(store.getTask(id), taskMissing);
    res.json(store.updateTask(id, taskInput(objectBody(req), task)));
  });
  router.delete('/tasks/:id', remove(numericId, store.deleteTask, taskMissing));

  router.get('/notes', (req, res) => {
    const q = req.query.q === undefined ? '' : text(req.query.q, 'field.search', 250, {trim: true});
    res.json(store.listNotes(q));
  });
  router.post('/notes', (req, res) => res.status(201).json(store.createNote(noteInput(objectBody(req)))));
  router.patch('/notes/:id', (req, res) => {
    const id = numericId(req.params.id);
    const note = found(store.getNote(id), noteMissing);
    res.json(store.updateNote(id, noteInput(objectBody(req), note)));
  });
  router.delete('/notes/:id', remove(numericId, store.deleteNote, noteMissing));

  router.get('/habits', (req, res) => res.json(store.listHabits(viewDay(req))));
  router.post('/habits', (req, res) => res.status(201).json(store.createHabit(habitInput(objectBody(req)), viewDay(req))));
  router.patch('/habits/:id', (req, res) => {
    const id = numericId(req.params.id);
    const habit = found(store.getHabit(id), habitMissing);
    res.json(store.updateHabit(id, habitInput(objectBody(req), habit), viewDay(req)));
  });
  router.delete('/habits/:id', remove(numericId, store.deleteHabit, habitMissing));
  router.put('/habits/:id/completions/:date', (req, res) => {
    const id = numericId(req.params.id);
    const date = day(req.params.date, 'field.habitDate');
    const today = localDay();
    const asOf = viewDay(req, today);
    if (date > asOf || date > today) bad('error.futureHabit');
    const {done} = objectBody(req);
    if (typeof done !== 'boolean') bad('error.habitDoneRequired');
    res.json(found(store.setCompletion(id, date, done, asOf), habitMissing));
  });

  router.get('/sessions', (_req, res) => res.json(store.listSessions()));
  router.post('/sessions', (req, res) => {
    const {session, created} = store.createSession(sessionInput(objectBody(req)));
    res.status(created ? 201 : 200).json(session);
  });
  router.patch('/sessions/:id', (req, res) => {
    const id = sessionId(req.params.id);
    const body = objectBody(req);
    const label = sessionLabel(body.label);
    const current = found(store.getSession(id), sessionMissing);
    const taskId = Object.hasOwn(body, 'taskId') ? taskReference(body.taskId) : current.taskId;
    if (taskId !== null && !store.getTask(taskId)) bad(sessionTaskMissing);
    res.json(store.updateSession(id, {label, taskId}));
  });
  router.delete('/sessions/:id', remove(sessionId, store.deleteSession, sessionMissing));

  router.get('/timer-settings', (_req, res) => res.json(store.getTimerSettings()));
  router.patch('/timer-settings', (req, res) => {
    const input = objectBody(req);
    const settings = store.getTimerSettings();
    res.json(store.updateTimerSettings({
      focusMinutes: minutes(pick(input, 'focusMinutes', settings.focusMinutes), 180, 'field.focusMinutes'),
      breakMinutes: minutes(pick(input, 'breakMinutes', settings.breakMinutes), 60, 'field.breakMinutes'),
    }));
  });

  router.use((_req, res) => res.status(404).json({error: t('error.routeNotFound')}));
  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ApiError) return res.status(error.status).json({error: error.message});
    if (error instanceof URIError && error.status === 400) return res.status(400).json({error: t('error.routeInvalid')});
    return res.status(500).json({error: t('error.generic')});
  });
  return router;
}

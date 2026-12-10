import {createHmac, timingSafeEqual} from 'node:crypto';
import {Router} from 'express';
import {BACKUP_RETENTION, InvalidBackupError} from './store.mjs';

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const taskMissing = 'المهمة غير موجودة.';
const noteMissing = 'الملاحظة غير موجودة.';
const habitMissing = 'العادة غير موجودة.';
const sessionMissing = 'الجلسة غير موجودة.';
const sessionTaskMissing = 'المهمة المرتبطة غير موجودة.';
const bad = (message) => { throw new ApiError(400, message); };
const pick = (input, key, fallback) => Object.hasOwn(input, key) ? input[key] : fallback;

function found(result, message) {
  if (!result) throw new ApiError(404, message);
  return result;
}

function objectBody(req) {
  const {body} = req;
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('أرسل البيانات على شكل كائن JSON.');
  return body;
}

function text(value, field, max, {trim = false, required = false} = {}) {
  if (typeof value !== 'string' || value.includes('\0') || !value.isWellFormed()) bad(`أدخل نصًا صالحًا في حقل «${field}».`);
  if (value.length > max) bad(`الحد الأقصى لحقل «${field}» هو ${max} حرفًا.`);
  const result = trim ? value.trim() : value;
  if (required && !result.trim()) bad(`حقل «${field}» مطلوب.`);
  return result;
}

function choice(value, options, field) {
  if (!options.includes(value)) bad(`اختر قيمة من الخيارات المتاحة لحقل «${field}».`);
  return value;
}

function minutes(value, max, field) {
  if (!Number.isInteger(value) || value < 1 || value > max) bad(`أدخل عدد دقائق صحيحًا بين 1 و${max} في حقل «${field}».`);
  return value;
}

function numericId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1 || String(id) !== value) bad('المعرّف غير صالح.');
  return id;
}

function sessionId(value) {
  const id = text(value, 'معرّف الجلسة', 128, {required: true});
  if (/[\u0000-\u001f\u007f]/u.test(id) || id === '.' || id === '..') bad('معرّف الجلسة غير صالح.');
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
  if (!isDay(value)) bad(`أدخل تاريخًا صالحًا بصيغة YYYY-MM-DD في حقل «${field}».`);
  return value;
}

function viewDay(req, fallback = localDay()) {
  const date = req.query.date === undefined ? fallback : day(req.query.date, 'تاريخ العرض');
  if (date < '0001-01-07') bad('اختر تاريخ عرض يتيح عرض الأيام السبعة.');
  return date;
}

function sessionEnd(value) {
  const message = 'أدخل وقت انتهاء صالحًا للجلسة مع المنطقة الزمنية.';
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
  const title = text(pick(input, 'title', prior?.title), 'عنوان المهمة', 120, {required: true, trim: true});
  const details = text(pick(input, 'details', prior?.details ?? ''), 'تفاصيل المهمة', 2000);
  const status = choice(pick(input, 'status', prior?.status ?? 'today'), ['today', 'upcoming', 'done'], 'حالة المهمة');
  const priority = choice(pick(input, 'priority', prior?.priority ?? 'medium'), ['low', 'medium', 'high'], 'الأولوية');
  const due = pick(input, 'dueDate', prior?.dueDate ?? null);
  const dueDate = due === null ? null : day(due, 'تاريخ الاستحقاق');
  const completionDay = Object.hasOwn(input, 'date') ? day(input.date, 'تاريخ الإكمال') : localDay();
  const completedDate = status === 'done' ? prior?.completedDate ?? completionDay : null;
  return {title, details, status, priority, dueDate, completedDate};
}

function noteInput(input, prior) {
  let title = text(pick(input, 'title', prior?.title ?? ''), 'عنوان الملاحظة', 120, {trim: true});
  const body = text(pick(input, 'body', prior?.body ?? ''), 'نص الملاحظة', 12000);
  if (!title) {
    const firstLine = body.trim().split(/[\r\n]/u, 1)[0];
    if (!firstLine) bad('اكتب عنوانًا أو محتوى للملاحظة.');
    title = firstLine.slice(0, 120).replace(/[\uD800-\uDBFF]$/u, '').trimEnd();
  }
  const rawTags = pick(input, 'tags', prior?.tags ?? []);
  if (!Array.isArray(rawTags) || rawTags.length > 125) bad('أرسل الوسوم في قائمة لا تتجاوز 125 وسمًا.');
  const tags = [...new Set(rawTags.map((value) => text(value, 'الوسم', 250, {required: true, trim: true})))];
  return {title, body, tags};
}

function habitInput(input, prior) {
  return {
    name: text(pick(input, 'name', prior?.name), 'اسم العادة', 100, {required: true, trim: true}),
    description: text(pick(input, 'description', prior?.description ?? ''), 'وصف العادة', 1000),
  };
}

const sessionLabel = (value) => text(value, 'اسم الجلسة', 120, {trim: true});

function taskReference(value) {
  if (value === null) return null;
  if (!Number.isSafeInteger(value) || value < 1) bad('أرسل معرّف مهمة صالحًا أو اتركه فارغًا.');
  return value;
}

function sessionInput(input) {
  const kind = choice(input.kind, ['focus', 'break'], 'نوع الجلسة');
  return {
    id: sessionId(input.id),
    kind,
    minutes: minutes(input.minutes, kind === 'focus' ? 180 : 60, 'مدة الجلسة'),
    date: day(input.date, 'تاريخ الجلسة'),
    endedAt: sessionEnd(input.endedAt),
    label: sessionLabel(pick(input, 'label', '')),
    taskId: Object.hasOwn(input, 'taskId') ? taskReference(input.taskId) : null,
  };
}

const DEFAULT_PASSCODE = '1234';
const MIN_CLOUD_PASSCODE = 8;
const LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60_000;
const tooManyLogins = 'محاولات دخول كثيرة فاشلة. انتظر قليلًا ثم حاول مرة أخرى.';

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
    throw new Error('CLOUD_DEPLOY=1 يتطلب ضبط LIFE_OS_PASSCODE برمز خاص؛ الرمز الافتراضي 1234 مرفوض.');
  }
  if (passcode.length < MIN_CLOUD_PASSCODE) {
    throw new Error(`CLOUD_DEPLOY=1 يتطلب رمز دخول من ${MIN_CLOUD_PASSCODE} أحرف على الأقل.`);
  }
}

const positive = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 1 ? Math.floor(number) : fallback;
};

function getSigningSecret(passcode) {
  return process.env.LIFE_OS_SESSION_SECRET || `${passcode}:life-os-session-key`;
}

function createToken(passcode) {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({exp}), 'utf8').toString('base64url');
  const sig = createHmac('sha256', getSigningSecret(passcode)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token, passcode) {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = createHmac('sha256', getSigningSecret(passcode)).update(payload).digest('base64url');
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
  const passcode = resolvePasscode();
  const maxAttempts = positive(options.loginAttempts ?? process.env.LIFE_OS_LOGIN_MAX_ATTEMPTS, LOGIN_ATTEMPTS);
  const windowMs = positive(options.loginWindowMs ?? process.env.LIFE_OS_LOGIN_WINDOW_MS, LOGIN_WINDOW_MS);
  const failures = new Map();

  const blocked = (res, until) => {
    res.set('Retry-After', String(Math.max(1, Math.ceil((until - Date.now()) / 1000))));
    throw new ApiError(429, tooManyLogins);
  };

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/auth/status', (req, res) => {
    const token = extractToken(req);
    res.json({
      protected: true,
      authenticated: verifyToken(token, passcode),
      weakPasscode: isWeakPasscode(passcode),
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
    const inputCode = text(body.passcode, 'رمز الدخول', 128, {required: true});
    if (!equalSecret(inputCode, passcode)) {
      const record = failures.get(client) ?? {count: 0, firstAt: nowMs};
      record.count += 1;
      if (record.count >= maxAttempts) record.blockedUntil = nowMs + windowMs;
      failures.set(client, record);
      if (record.blockedUntil) blocked(res, record.blockedUntil);
      throw new ApiError(401, 'رمز الدخول غير صحيح.');
    }
    failures.delete(client);
    const token = createToken(passcode);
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
    if (!verifyToken(token, passcode)) {
      throw new ApiError(401, 'يلزم إدخال رمز الدخول للوصول إلى البيانات.');
    }
    next();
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
    const summary = store.importBackup(body, asOf);
    res.json({
      imported: true,
      summary,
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
      if (error instanceof InvalidBackupError) bad(error.message);
      throw error;
    }
    res.json(found(result, 'النسخة الاحتياطية غير موجودة.'));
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
    const q = req.query.q === undefined ? '' : text(req.query.q, 'البحث', 250, {trim: true});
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
    const date = day(req.params.date, 'تاريخ تسجيل العادة');
    const today = localDay();
    const asOf = viewDay(req, today);
    if (date > asOf || date > today) bad('لا يمكنك تسجيل عادة في يوم مستقبلي.');
    const {done} = objectBody(req);
    if (typeof done !== 'boolean') bad('حدّد ما إذا كانت العادة مكتملة أم لا.');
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
      focusMinutes: minutes(pick(input, 'focusMinutes', settings.focusMinutes), 180, 'مدة التركيز'),
      breakMinutes: minutes(pick(input, 'breakMinutes', settings.breakMinutes), 60, 'مدة الاستراحة'),
    }));
  });

  router.use((_req, res) => res.status(404).json({error: 'العنوان المطلوب غير موجود.'}));
  router.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ApiError) return res.status(error.status).json({error: error.message});
    if (error instanceof URIError && error.status === 400) return res.status(400).json({error: 'العنوان المطلوب غير صالح.'});
    return res.status(500).json({error: 'تعذّر إتمام الطلب. حاول مرة أخرى.'});
  });
  return router;
}

import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {BellRing, CircleAlert, ClipboardList, Database, Download, EllipsisVertical, FileDown, FileUp, History, House, KeyRound, LoaderCircle, LogOut, NotebookPen, RotateCw, Search, Sprout, Timer, X, type LucideIcon} from 'lucide-react';
import {api, authStatus, clearAuthToken, createBackup, loginWithPasscode, logoutSession, listFor, putRow, ApiError, type Data, type Habit, type HabitInput, type Note, type NoteInput, type Session, type Task, type TaskInput, type TimerSettings} from './api';
import {DataMenu} from './DataMenu';
import {navShift} from './motion';
import {PasscodeDialog} from './PasscodeDialog';
import {Dashboard} from './Dashboard';
import {TaskEditor, Tasks} from './Tasks';
import {NoteEditor, Notes} from './Notes';
import {Habits} from './Habits';
import {Focus} from './Focus';
import {dayKey, formatMoment, numeral} from './time';
import {usePomodoro} from './timer';
import {confirmMatches, DangerConfirm, Empty, FormError, Modal, SubmitButton, useSubmit} from './ui';
import {errorText, savedText, type Entity} from './feedback';
import {LanguagePicker} from './LanguagePicker';
import {t as translate, type Key} from './i18n';
import {useT} from './i18n/provider';
import {BrandMark} from './logo';
import {Splash} from './Splash';
import {PageSkeleton} from './Skeleton';
import {NoticeList, useNotices} from './notices';
import {CommandPalette} from './CommandPalette';
import {EveningReview} from './EveningReview';
import {changedSince, readVisit, shouldSummarize, writeVisit} from './visit';
import {hideKey, pendingKey, showKey, undoWindow, visibleData, type UndoEntity} from './undo';
import {dequeue, enqueue, enqueueUpdate, isOfflineError, readOutbox, updateId, writeOutbox, type OutboxKind, type OutboxOp} from './outbox';
import {editedNote, editedTask, toggledTask, trackedHabit} from './offlineEdits';
import {clearSnapshot, readSnapshot, snapshotFor, snapshotIsOld, writeSnapshot} from './snapshot';
import {readScroll, writeScroll} from './scroll';
import {readIntake, stripIntake, type Intake} from './intake';
import {readLastSync, writeLastSync} from './sync';
import {readLastExport, writeLastExport} from './backupReminder';

type Page = 'home' | 'tasks' | 'notes' | 'habits' | 'focus' | 'stats';
const PAGE_ORDER: Page[] = ['home', 'tasks', 'notes', 'habits', 'focus', 'stats'];

// H2: the report page and the backup browser are only fetched when opened.
const Stats = lazy(() => import('./Stats').then((module) => ({default: module.Stats})));
const Backups = lazy(() => import('./Backups').then((module) => ({default: module.Backups})));
const links: {id: Page; label: Key; short: Key; icon: LucideIcon}[] = [
  {id: 'home', label: 'nav.home', short: 'nav.short.home', icon: House}, {id: 'tasks', label: 'nav.tasks', short: 'nav.short.tasks', icon: ClipboardList},
  {id: 'notes', label: 'nav.notes', short: 'nav.short.notes', icon: NotebookPen}, {id: 'habits', label: 'nav.habits', short: 'nav.short.habits', icon: Sprout},
  {id: 'focus', label: 'nav.focus', short: 'nav.short.focus', icon: Timer},
];
const readPage = (): Page => location.hash === '#stats' ? 'stats' : links.find(({id}) => `#${id}` === location.hash)?.id ?? 'home';

type InstallPrompt = Event & {prompt(): Promise<unknown>; userChoice: Promise<{outcome: 'accepted' | 'dismissed'}>};

type PendingImport = {
  fileName: string;
  payload: Record<string, unknown>;
  exportedAt?: string;
  counts: {tasks: number; notes: number; habits: number; sessions: number};
};

type ImportSummary = {
  tasksCount: number;
  notesCount: number;
  habitsCount: number;
  sessionsCount: number;
};

function parseBackupPreview(fileName: string, rawText: string): PendingImport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(translate('backup.invalidJson'));
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(translate('backup.invalidShape'));
  }
  const obj = parsed as Record<string, unknown>;
  const source = obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
    ? (obj.data as Record<string, unknown>)
    : obj;
  const countArr = (key: string) => (Array.isArray(source[key]) ? source[key].length : 0);
  const exportedAt = typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined;
  return {
    fileName,
    payload: obj,
    exportedAt,
    counts: {
      tasks: countArr('tasks'),
      notes: countArr('notes'),
      habits: countArr('habits'),
      sessions: countArr('sessions'),
    },
  };
}

function Install() {
  const {t} = useT();
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [installed, setInstalled] = useState(() => matchMedia('(display-mode: standalone)').matches);
  useEffect(() => {
    const prepare = (event: Event) => {event.preventDefault(); setPrompt(event as InstallPrompt);};
    const complete = () => {setInstalled(true); setPrompt(null); setShowHelp(false);};
    window.addEventListener('beforeinstallprompt', prepare);
    window.addEventListener('appinstalled', complete);
    return () => {window.removeEventListener('beforeinstallprompt', prepare); window.removeEventListener('appinstalled', complete);};
  }, []);
  const show = async () => {
    if (!prompt) {setShowHelp(true); return;}
    try {await prompt.prompt(); const result = await prompt.userChoice; if (result.outcome === 'accepted') setInstalled(true);}
    catch {setShowHelp(true);}
    finally {setPrompt(null);}
  };
  if (installed) return null;
  return <><button type="button" className="button secondary install" aria-label={t('install.label')} title={t('install.label')} onClick={() => void show()}><Download size={17}/><span className="install-label">{t('install.button')}</span></button>
    {showHelp && <Modal title={t('install.title')} onClose={() => setShowHelp(false)}><div className="form-stack">
      <p>{t('install.intro')} <strong>{t('install.action')}</strong> {t('install.or')} <strong>{t('install.alternative')}</strong>.</p>
      <p className="muted">{t('install.server')}</p>
      <div className="form-actions"><button type="button" className="button primary" onClick={() => setShowHelp(false)}>{t('install.done')}</button></div>
    </div></Modal>}
  </>;
}

function Brand() {
  const {t} = useT();
  return <a className="brand" href="#home" aria-label={t('app.brand')}><span className="brand-icon" aria-hidden="true"><BrandMark/></span><span><strong>{t('app.name')}</strong><small>{t('app.tagline')}</small></span></a>;
}

function PasscodeGate({onSuccess}: {onSuccess: () => void}) {
  const {t} = useT();
  const [passcode, setPasscode] = useState('');
  const submit = useSubmit();

  const send = (event: FormEvent) => {
    event.preventDefault();
    const code = passcode.trim();
    void submit.run(async () => {
      if (!code) throw new Error(t('gate.required'));
      await loginWithPasscode(code);
      setPasscode('');
      onSuccess();
    });
  };

  return (
    <div className="panel form-stack" style={{maxWidth: 420, margin: '2rem auto'}}>
      <div className="flex items-center gap-2">
        <KeyRound size={20}/>
        <h2 style={{margin: 0}}>{t('gate.title')}</h2>
      </div>
      <p className="muted" style={{margin: 0}}>{t('gate.text')}</p>
      <LanguagePicker/>
      <form onSubmit={send} className="form-stack">
        <label className="form-stack" style={{gap: 6}}>
          <span>{t('gate.label')}</span>
          <input
            type="password"
            value={passcode}
            onChange={(event) => setPasscode(event.target.value)}
            placeholder={t('gate.placeholder')}
            autoComplete="current-password"
            disabled={submit.busy}
            autoFocus
          />
        </label>
        <FormError error={submit.error}/>
        <div className="form-actions">
          <SubmitButton busy={submit.busy}>{t('gate.enter')}</SubmitButton>
        </div>
      </form>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>(readPage);
  const [date, setDate] = useState(dayKey);
  const [data, setData] = useState<Data | null>(null);
  const [issue, setIssue] = useState('');
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  const [lastExport, setLastExport] = useState<number | null>(readLastExport);
  const [lastSync, setLastSync] = useState<number | null>(readLastSync);
  const [weekTick, setWeekTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [weakPasscode, setWeakPasscode] = useState(false);
  const [passcodeNotice, setPasscodeNotice] = useState(true);
  const [showBackups, setShowBackups] = useState(false);
  const [showDataMenu, setShowDataMenu] = useState(false);
  const [showPasscode, setShowPasscode] = useState(false);
  const lastPage = useRef<Page>(page);
  // N4: the shift is fixed during the render that changes page, so later
  // re-renders cannot restart the entrance animation.
  const shiftRef = useRef<'start' | 'end' | 'none'>('none');
  if (lastPage.current !== page) {
    shiftRef.current = navShift(lastPage.current, page, PAGE_ORDER);
    lastPage.current = page;
  }
  const enterShift = shiftRef.current;
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [quick, setQuick] = useState<{kind: 'task' | 'note'; title?: string; body?: string} | null>(null);
  // A share from the phone's share sheet, or a long-press shortcut, arrives as
  // query parameters. It is read once, and the address bar is cleaned so a
  // reload never reopens the same editor over fresh work.
  const [intake] = useState<Intake>(() => readIntake(location.search));
  const intakeApplied = useRef(false);
  const [palette, setPalette] = useState(false);
  const [evening, setEvening] = useState(false);
  const [seed, setSeed] = useState<{text: string; at: number}>({text: '', at: 0});
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [outbox, setOutbox] = useState<OutboxOp[]>(readOutbox);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [importWord, setImportWord] = useState('');
  const undoRef = useRef(new Map<string, number>());
  const syncing = useRef(false);
  const {notify} = useNotices();
  const {t, locale} = useT();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const exportRef = useRef(false);
  const importRef = useRef(false);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const mutate = useCallback((f: (before: Data) => Data) => setData((before) => before ? f(before) : before), []);
  const addSession = useCallback((session: Session) => mutate((before) => ({...before, sessions: putRow(before.sessions, session)})), [mutate]);
  const timer = usePomodoro(addSession);
  // Stable callbacks read the values that change (rows, date, clock, language)
  // through this ref instead of closing over them: their identity survives the
  // once-a-second tick, so memoized pages skip renders they do not need, while
  // the data they read is always the current one.
  const latest = useRef({data, date, timer, t, locale});
  latest.current = {data, date, timer, t, locale};

  const handleApiError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      clearAuthToken();
      clearSnapshot();
      setData(null);
      setCachedAt(null);
      setLocked(true);
      return true;
    }
    return false;
  }, []);

  /**
   * A1: the row disappears immediately, but the DELETE only leaves the browser
   * when the undo window ends, so every field (completion date, streaks) stays
   * exactly as it was.
   */
  const deferDelete = useCallback((entity: UndoEntity, id: number | string, path: string, apply: (before: Data) => Data, queue?: OutboxKind) => {
    const key = pendingKey(entity, id);
    setHidden((rows) => hideKey(rows, key));
    const finish = async () => {
      undoRef.current.delete(key);
      try {
        await api(path, 'DELETE');
        mutate(apply);
        setHidden((rows) => showKey(rows, key));
        return;
      } catch (error) {
        if (queue && isOfflineError(error)) {
          const op: OutboxOp = {id: `delete-${queue}-${String(id)}-${Date.now()}`, kind: queue, op: 'delete', targetId: Number(id), at: Date.now()};
          setOutbox((rows) => writeOutbox(enqueue(rows, op)));
          notify('success', latest.current.t('undo.queued'));
          return;
        }
        if (handleApiError(error)) return;
        setHidden((rows) => showKey(rows, key));
        notify('error', errorText(error, 'error.save', latest.current.locale));
      }
    };
    const timer = window.setTimeout(() => {void finish();}, undoWindow);
    undoRef.current.set(key, timer);
    const label = entity === 'tasks' ? 'task' : entity === 'notes' ? 'note' : entity === 'habits' ? 'habit' : 'session';
    notify('success', savedText(label as Entity, 'deleted', latest.current.locale), {
      label: latest.current.t('common.undo'),
      duration: undoWindow,
      run: () => {
        const pending = undoRef.current.get(key);
        if (pending !== undefined) window.clearTimeout(pending);
        undoRef.current.delete(key);
        setHidden((rows) => showKey(rows, key));
        notify('success', latest.current.t('undo.restored'));
      },
    });
  }, [handleApiError, mutate, notify]);

  const queueCreate = useCallback((kind: OutboxKind, input: TaskInput | NoteInput): Task | Note => {
    const {date} = latest.current;
    const at = Date.now();
    const stamp = new Date(at).toISOString();
    setOutbox((rows) => writeOutbox(enqueue(rows, {id: `create-${kind}-${at}`, kind, op: 'create', body: {...input}, targetId: -at, at})));
    if (kind === 'task') {
      const taskInput = input as TaskInput;
      const row: Task = {...taskInput, id: -at, createdAt: stamp, updatedAt: stamp, completedDate: taskInput.status === 'done' ? date : null, recurrence: taskInput.recurrence ?? 'none', seriesId: null};
      mutate((before) => ({...before, tasks: [row, ...before.tasks]}));
      notify('success', latest.current.t('offline.queued'));
      return row;
    }
    const row: Note = {...(input as NoteInput), id: -at, createdAt: stamp, updatedAt: stamp};
    mutate((before) => ({...before, notes: [row, ...before.notes]}));
    notify('success', latest.current.t('offline.queued'));
    return row;
  }, [mutate, notify]);

  /** G1: an edit is applied locally at once and replayed when the server answers. */
  const queueEdit = useCallback((kind: OutboxKind, targetId: number, body: Record<string, unknown>, day?: string) => {
    const op: OutboxOp = {id: updateId(kind, targetId, day), kind, op: 'update', targetId, body, day, at: Date.now()};
    const next = enqueueUpdate(outbox, op);
    setOutbox(writeOutbox(next));
    // A queued create absorbs the edit; an unknown temporary row has nowhere to go.
    const kept = next.some((item) => (item.op === 'update' && item.kind === kind && item.targetId === targetId && item.day === day)
      || (item.op === 'create' && item.targetId === targetId));
    if (kept) notify('success', latest.current.t('offline.queuedEdit'));
  }, [notify, outbox]);

  /** Replays queued creates, edits and deletes once the server answers again. */
  const flushOutbox = useCallback(async () => {
    if (syncing.current) return;
    const queued = readOutbox();
    if (!queued.length) return;
    syncing.current = true;
    let sent = 0;
    let dropped = 0;
    for (const op of queued) {
      try {
        if (op.op === 'create') {
          const row = op.kind === 'task'
            ? await api<Task>(listFor('/tasks', date), 'POST', {...op.body, date})
            : await api<Note>('/notes', 'POST', op.body);
          const tempId = -op.at;
          mutate((before) => op.kind === 'task'
            ? {...before, tasks: putRow(before.tasks.filter((item) => item.id !== tempId), row as Task)}
            : {...before, notes: putRow(before.notes.filter((item) => item.id !== tempId), row as Note)});
        } else if (op.op === 'update' && op.targetId !== undefined) {
          if (op.kind === 'habit') {
            if (op.day) await api<Habit>(listFor(`/habits/${op.targetId}/completions/${op.day}`, date), 'PUT', {done: Boolean(op.body?.done)});
            else await api<Habit>(listFor(`/habits/${op.targetId}`, date), 'PATCH', op.body ?? {});
          } else if (op.kind === 'task') {
            const row = await api<Task>(`/tasks/${op.targetId}`, 'PATCH', {...op.body, date});
            mutate((before) => ({...before, tasks: putRow(before.tasks, row)}));
          } else {
            const note = await api<Note>(`/notes/${op.targetId}`, 'PATCH', op.body ?? {});
            mutate((before) => ({...before, notes: putRow(before.notes, note)}));
          }
        } else if (op.targetId !== undefined) {
          await api(op.kind === 'task' ? `/tasks/${op.targetId}` : `/notes/${op.targetId}`, 'DELETE');
          mutate((before) => op.kind === 'task'
            ? {...before, tasks: before.tasks.filter((item) => item.id !== op.targetId)}
            : {...before, notes: before.notes.filter((item) => item.id !== op.targetId)});
          setHidden((rows) => showKey(rows, pendingKey(op.kind === 'task' ? 'tasks' : 'notes', op.targetId as number)));
        }
        sent += 1;
        setOutbox((rows) => writeOutbox(dequeue(rows, op.id)));
      } catch (error) {
        if (isOfflineError(error) || (error instanceof ApiError && error.status === 401)) {
          if (error instanceof ApiError) handleApiError(error);
          break;
        }
        if (error instanceof ApiError && error.status >= 500) break;
        dropped += 1;
        if (op.op === 'create') {
          const tempId = -op.at;
          mutate((before) => op.kind === 'task'
            ? {...before, tasks: before.tasks.filter((item) => item.id !== tempId)}
            : {...before, notes: before.notes.filter((item) => item.id !== tempId)});
        }
        setOutbox((rows) => writeOutbox(dequeue(rows, op.id)));
      }
    }
    if (sent) {
      setLastSync(writeLastSync());
      notify('success', t('offline.synced', {count: numeral(sent, locale)}));
      reload();
    }
    if (dropped) {
      notify('error', t('offline.dropped'));
      // A dropped edit means the local row no longer matches the server.
      if (!sent) reload();
    }
    syncing.current = false;
  }, [date, handleApiError, locale, mutate, notify, reload, t]);

  // The intake waits for the rows to load, so a share opened from cold never
  // lands on the passcode gate or on an empty screen.
  useEffect(() => {
    if (!intake.kind || intakeApplied.current || locked || !data) return;
    intakeApplied.current = true;
    if (intake.kind === 'focus') location.hash = '#focus';
    else setQuick({kind: intake.kind, title: intake.title || undefined, body: intake.body || undefined});
    history.replaceState(null, '', stripIntake(location.href));
  }, [data, intake, locked]);

  // H1: every page returns to where it was left, once its content is on screen.
  const restoredFor = useRef<Page | null>(null);
  useEffect(() => {
    if (!data || restoredFor.current === page) return;
    restoredFor.current = page;
    window.scrollTo({top: readScroll()[page] ?? 0, behavior: 'instant'});
  }, [data, page]);
  useEffect(() => {
    let frame = 0;
    const remember = () => {
      frame = 0;
      writeScroll(page, window.scrollY);
      headerRef.current?.classList.toggle('is-stuck', window.scrollY > 6);
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(remember);
    };
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [page]);
  useEffect(() => {
    const route = () => setPage(readPage());
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);
  // B1: ⌘K / Ctrl+K (and "/" outside a field) opens the palette from anywhere.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPalette((open) => !open);
        return;
      }
      if (!typing && event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  useEffect(() => {
    const update = () => setDate(dayKey());
    const tick = window.setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => {window.clearInterval(tick); document.removeEventListener('visibilitychange', update);};
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setIssue('');

    (async () => {
      try {
        const status = await authStatus(controller.signal);
        if (controller.signal.aborted) return;
        if (status.protected && !status.authenticated) {
          setData(null);
          setLocked(true);
          return;
        }
        setLocked(false);
        setWeakPasscode(Boolean(status.weakPasscode));
        const payload = await api<Data>(listFor('/bootstrap', date), 'GET', undefined, controller.signal);
        if (controller.signal.aborted) return;
        setData(payload);
        setIssue('');
        setCachedAt(null);
        writeSnapshot(date, payload);
        setLastSync(writeLastSync());
      } catch (error) {
        if (controller.signal.aborted) return;
        if (handleApiError(error)) return;
        // F1: a failed load falls back to the copy saved earlier today.
        const cached = snapshotFor(readSnapshot<Data>(), date);
        if (cached) {
          setData(cached.data);
          setCachedAt(cached.savedAt);
          setIssue('');
        } else {
          setIssue(error instanceof Error ? error.message : t('header.loadFailed'));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [date, revision, handleApiError, t]);
  // F1: after any successful change the cached copy follows the live rows,
  // except while the app is running from that copy.
  useEffect(() => {
    if (!data || locked || cachedAt !== null) return;
    const handle = window.setTimeout(() => writeSnapshot(date, data), 1_500);
    return () => window.clearTimeout(handle);
  }, [cachedAt, data, date, locked]);
  // B9: a short "since your last visit" note, only after a real absence.
  const visitChecked = useRef(false);
  useEffect(() => {
    if (!data || locked || visitChecked.current) return;
    visitChecked.current = true;
    const last = readVisit();
    writeVisit();
    if (!shouldSummarize(last)) return;
    const hours = Math.max(1, Math.round((Date.now() - (last as number)) / 3_600_000));
    const since = hours >= 48 ? t('visit.days', {count: numeral(Math.round(hours / 24), locale)}) : t('visit.hours', {count: numeral(hours, locale)});
    const count = changedSince(data, last as number);
    notify('success', `${t('visit.back', {since})}${count ? ` ${t('visit.changes', {count: numeral(count, locale)})}` : ''}`);
  }, [data, locked, locale, notify, t]);
  useEffect(() => {
    const reconnect = () => {setRevision((value) => value + 1); void flushOutbox();};
    const offline = () => setOnline(false);
    const back = () => setOnline(true);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', offline);
    window.addEventListener('online', back);
    return () => {window.removeEventListener('online', reconnect); window.removeEventListener('offline', offline); window.removeEventListener('online', back);};
  }, [flushOutbox]);
  const flushRef = useRef(flushOutbox);
  flushRef.current = flushOutbox;
  useEffect(() => {void flushRef.current();}, []);
  useEffect(() => {
    const timers = undoRef.current;
    return () => {for (const timer of timers.values()) window.clearTimeout(timer); timers.clear();};
  }, []);
  // A7: the tab title announces a finished session even from another page.
  useEffect(() => {
    if (!timer.alert) return;
    const previous = document.title;
    document.title = `⏰ ${t('app.name')}`;
    return () => {document.title = previous;};
  }, [timer.alert, t]);

  const logout = async () => {
    for (const timer of undoRef.current.values()) window.clearTimeout(timer);
    undoRef.current.clear();
    await logoutSession();
    // The cached copy holds personal rows: it must not outlive the session.
    clearSnapshot();
    setData(null);
    setCachedAt(null);
    setLocked(true);
  };

  const exportBackup = useCallback(async () => {
    if (exportRef.current) return;
    exportRef.current = true;
    setExporting(true);
    try {
      const snapshot = await api<unknown>('/backup/export');
      const fileName = `life-os-backup-${dayKey()}.json`;
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {type: 'application/json;charset=utf-8'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setLastExport(writeLastExport());
      notify('success', latest.current.t('backup.exported', {file: fileName}));
    } catch (error) {
      if (handleApiError(error)) return;
      notify('error', errorText(error, 'backup.exportFailed', latest.current.locale));
    } finally {
      exportRef.current = false;
      setExporting(false);
    }
  }, [handleApiError, notify]);

  const exportNow = useCallback(() => void exportBackup(), [exportBackup]);

  const onFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setPendingImport(parseBackupPreview(file.name, text));
    } catch (error) {
      notify('error', errorText(error, 'backup.readFailed', locale));
    }
  };

  const confirmImport = async () => {
    if (!pendingImport || importRef.current) return;
    importRef.current = true;
    setImporting(true);
    let manualCopy = '';
    try {
      // A6: keep a copy of the current state next to the file being imported,
      // so a valid-but-wrong backup can always be walked back.
      manualCopy = (await createBackup()).backup?.name ?? '';
    } catch {
      // The server import runs in a transaction, so a failure still changes nothing.
    }
    try {
      const result = await api<{imported: boolean; summary: ImportSummary; safetyCopy?: string}>(
        listFor('/backup/import', date),
        'POST',
        pendingImport.payload
      );
      setPendingImport(null);
      setImportWord('');
      reload();
      const s = result.summary;
      const copy = result.safetyCopy || manualCopy;
      const base = t('backup.imported', {tasks: s.tasksCount, notes: s.notesCount, habits: s.habitsCount, sessions: s.sessionsCount});
      notify('success', copy ? `${base} ${t('backup.safetyCreated', {name: copy})}` : base);
    } catch (error) {
      if (handleApiError(error)) {
        setPendingImport(null);
        return;
      }
      notify('error', `${errorText(error, 'backup.importFailed', locale)} ${t('backup.importSafeHint')}`);
    } finally {
      importRef.current = false;
      setImporting(false);
    }
  };

  const syncTask = useCallback((task: Task) => {mutate((before) => ({...before, tasks: putRow(before.tasks, task)})); return task;}, [mutate]);
  const toggleTask = useCallback(async (task: Task) => {
    const {date} = latest.current;
    const next = task.status === 'done' ? (task.dueDate && task.dueDate > date ? 'upcoming' : 'today') : 'done';
    try {
      const saved = syncTask(await api<Task>(`/tasks/${task.id}`, 'PATCH', {status: next, date}));
      // A repeating task opens its next occurrence on the server, so the list is
      // fetched again to show it: one rare request instead of a second source of truth.
      if (next === 'done' && saved.recurrence !== 'none') reload();
      return saved;
    } catch (error) {
      if (isOfflineError(error)) {
        queueEdit('task', task.id, {status: next, date});
        return syncTask(toggledTask(task, next, date));
      }
      if (handleApiError(error)) throw error;
      throw error;
    }
  }, [handleApiError, queueEdit, reload, syncTask]);
  const taskMutation = useMemo(() => ({
    toggle: toggleTask,
    async save(input: TaskInput, id?: number) {
      const {date, data} = latest.current;
      if (id) {
        try {
          const was = data?.tasks.find((item) => item.id === id);
          const saved = syncTask(await api<Task>(`/tasks/${id}`, 'PATCH', {...input, date}));
          if (saved.status === 'done' && was?.status !== 'done' && saved.recurrence !== 'none') reload();
          return saved;
        } catch (error) {
          if (isOfflineError(error)) {
            const local = data?.tasks.find((item) => item.id === id);
            if (local) {
              queueEdit('task', id, {...input, date});
              return syncTask(editedTask(local, input, date));
            }
          }
          handleApiError(error);
          throw error;
        }
      }
      try {
        return syncTask(await api<Task>('/tasks', 'POST', {...input, date}));
      } catch (error) {
        if (isOfflineError(error)) return queueCreate('task', input) as Task;
        handleApiError(error);
        throw error;
      }
    },
    async remove(id: number) {
      deferDelete('tasks', id, `/tasks/${id}`, (before) => ({...before, tasks: before.tasks.filter((item) => item.id !== id)}), 'task');
    },
  }), [deferDelete, handleApiError, queueCreate, queueEdit, reload, syncTask, toggleTask]);
  const noteMutation = useMemo(() => ({
    async save(input: NoteInput, id?: number) {
      const {data} = latest.current;
      if (id) {
        try {
          const note = await api<Note>(`/notes/${id}`, 'PATCH', input);
          mutate((before) => ({...before, notes: putRow(before.notes, note)}));
          return note;
        } catch (error) {
          if (isOfflineError(error)) {
            const local = data?.notes.find((item) => item.id === id);
            if (local) {
              queueEdit('note', id, input);
              const optimistic = editedNote(local, input);
              mutate((before) => ({...before, notes: putRow(before.notes, optimistic)}));
              return optimistic;
            }
          }
          handleApiError(error);
          throw error;
        }
      }
      try {
        const note = await api<Note>('/notes', 'POST', input);
        mutate((before) => ({...before, notes: putRow(before.notes, note)}));
        return note;
      } catch (error) {
        if (isOfflineError(error)) return queueCreate('note', input) as Note;
        handleApiError(error);
        throw error;
      }
    },
    async remove(id: number) {
      deferDelete('notes', id, `/notes/${id}`, (before) => ({...before, notes: before.notes.filter((item) => item.id !== id)}), 'note');
    },
  }), [deferDelete, handleApiError, mutate, queueCreate, queueEdit]);
  const syncHabit = useCallback((habit: Habit) => {mutate((before) => ({...before, habits: putRow(before.habits, habit)})); return habit;}, [mutate]);
  const trackHabit = useCallback(async (id: number, checkDate: string, done: boolean) => {
    const {date, data} = latest.current;
    try {
      return syncHabit(await api<Habit>(listFor(`/habits/${id}/completions/${checkDate}`, date), 'PUT', {done}));
    } catch (error) {
      if (isOfflineError(error)) {
        const local = data?.habits.find((item) => item.id === id);
        if (local) {
          queueEdit('habit', id, {done}, checkDate);
          return syncHabit(trackedHabit(local, checkDate, done, date));
        }
      }
      handleApiError(error);
      throw error;
    }
  }, [handleApiError, queueEdit, syncHabit]);
  const habitMutation = useMemo(() => ({
    track: (habit: Habit, checked: string, done: boolean) => trackHabit(habit.id, checked, done),
    async save(input: HabitInput, id?: number) {
      const {date, data} = latest.current;
      try {
        return syncHabit(await api<Habit>(listFor(id ? `/habits/${id}` : '/habits', date), id ? 'PATCH' : 'POST', input));
      } catch (error) {
        if (id && isOfflineError(error)) {
          const local = data?.habits.find((item) => item.id === id);
          if (local) {
            queueEdit('habit', id, input);
            return syncHabit({...local, ...input});
          }
        }
        handleApiError(error);
        throw error;
      }
    },
    async remove(id: number) {
      deferDelete('habits', id, `/habits/${id}`, (before) => ({...before, habits: before.habits.filter((item) => item.id !== id)}));
    },
  }), [deferDelete, handleApiError, queueEdit, syncHabit, trackHabit]);
  const focusMutation = useMemo(() => ({
    async settings(input: TimerSettings) {
      try {
        const timerSettings = await api<TimerSettings>('/timer-settings', 'PATCH', input);
        mutate((before) => ({...before, timerSettings}));
        return timerSettings;
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
    async edit(id: string, label: string) {
      try {
        const session = await api<Session>(`/sessions/${encodeURIComponent(id)}`, 'PATCH', {label});
        addSession(session);
        return session;
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
    async remove(id: string) {
      deferDelete('sessions', id, `/sessions/${encodeURIComponent(id)}`, (before) => ({...before, sessions: before.sessions.filter((item) => item.id !== id)}));
    },
    async complete(taskId: number) {
      const task = latest.current.data?.tasks.find((item) => item.id === taskId);
      if (task) await toggleTask(task);
    },
  }), [addSession, deferDelete, handleApiError, mutate, toggleTask]);
  // Props handed to memoized pages are stable, so the clock ticking once a
  // second re-renders the screen that shows it and nothing else.
  const trackToday = useCallback((id: number, done: boolean) => trackHabit(id, latest.current.date, done), [trackHabit]);
  const startFocus = useCallback(() => {
    const {timer: current, data: rows} = latest.current;
    if (!current.running && rows) current.start(rows.timerSettings.focusMinutes);
    location.hash = '#focus';
  }, []);
  const newTask = useCallback(() => setQuick({kind: 'task'}), []);
  const newNote = useCallback(() => setQuick({kind: 'note'}), []);
  const openEvening = useCallback(() => setEvening(true), []);
  const syncNow = useCallback(() => {reload(); void flushOutbox();}, [flushOutbox, reload]);
  // Pages only ever see rows that are not waiting out an undo window.
  const visible = useMemo<Data>(() => data ? visibleData(data, hidden) : {tasks: [], notes: [], habits: [], sessions: [], timerSettings: {focusMinutes: 25, breakMinutes: 5}}, [data, hidden]);
  return <>
    <Splash ready={!loading}/>
    <a href="#content" className="skip-link" onClick={(event) => {event.preventDefault(); document.getElementById('content')?.focus();}}>{t('app.skip')}</a>
    <header ref={headerRef} className="app-header shell flex items-center justify-between gap-4">
      <Brand/>
      <div className="header-actions">
        {!locked && data && (
          <>
            <button type="button" className="icon-button search-trigger" aria-label={t('palette.open')} title={`${t('palette.open')} (⌘K)`} onClick={() => setPalette(true)}><Search size={19}/></button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{display: 'none'}}
              onChange={(event) => void onFileSelected(event)}
            />
            <div className="desktop-actions">
              <button type="button" className="button secondary" onClick={exportNow} disabled={exporting || importing} title={t('header.exportTitle')}>
                {exporting ? <LoaderCircle className="spin" size={17}/> : <FileDown size={17}/>}
                <span>{t('header.export')}</span>
              </button>
              <button type="button" className="button secondary" onClick={() => fileInputRef.current?.click()} disabled={exporting || importing} title={t('header.importTitle')}>
                {importing ? <LoaderCircle className="spin" size={17}/> : <FileUp size={17}/>}
                <span>{t('header.import')}</span>
              </button>
              <button type="button" className="button secondary" onClick={() => setShowBackups(true)} disabled={exporting || importing} title={t('header.backupsTitle')}>
                <Database size={17}/>
                <span>{t('header.backups')}</span>
              </button>
            </div>
            <button
              type="button"
              className="icon-button header-menu"
              aria-label={t('header.menuLabel')}
              aria-haspopup="dialog"
              title={t('header.menuTitle')}
              disabled={exporting || importing}
              onClick={() => setShowDataMenu(true)}
            >
              <EllipsisVertical size={20}/>
            </button>
          </>
        )}
        <Install/>
        {!locked && data && (
          <button type="button" className="button secondary logout" aria-label={t('header.logout')} title={t('header.logout')} onClick={() => void logout()}>
            <LogOut size={17}/>
            <span className="logout-label">{t('header.logoutText')}</span>
          </button>
        )}
      </div>
    </header>
    <main id="content" className="shell main-shell" tabIndex={-1}>
      {!locked && data && (
        <button type="button" className="search-pill" onClick={() => setPalette(true)} aria-label={t('palette.open')}>
          <Search size={17}/><span>{t('palette.placeholder')}</span>
        </button>
      )}
      <NoticeList/>
      {cachedAt !== null && !locked && (
        <div className={`notice top-notice stale-bar${snapshotIsOld(cachedAt) ? ' is-old' : ''}`} role="status" aria-live="polite">
          <History size={19}/>
          <span>{t('offline.stale', {time: formatMoment(new Date(cachedAt).toISOString(), locale)})}</span>
          <button type="button" className="text-button" onClick={reload}>{t('common.retryAction')}</button>
        </div>
      )}
      {!online && (
        <div className="notice offline-bar" role="status" aria-live="polite">
          <CircleAlert size={19}/>
          <span>{t('offline.bar')}{outbox.length > 0 ? ` ${t('offline.pending', {count: numeral(outbox.length, locale)})}` : ''}</span>
          <button type="button" className="text-button" onClick={() => {reload(); void flushOutbox();}}>{t('offline.retry')}</button>
        </div>
      )}
      {weakPasscode && passcodeNotice && !locked && (
        <div className="notice top-notice" role="alert">
          <KeyRound size={19}/>
          <span>{t('header.weakPasscode')}</span>
          <button type="button" className="text-button" onClick={() => setShowPasscode(true)}>{t('header.setPasscode')}</button>
          <button type="button" className="icon-button" aria-label={t('common.hideNotice')} onClick={() => setPasscodeNotice(false)}><X size={17}/></button>
        </div>
      )}
      {timer.alert && page !== 'focus' && <div className="notice success top-notice" role="status"><BellRing size={19}/><span>{t(timer.alert)}</span><button type="button" className="icon-button" aria-label={t('common.hideNotice')} onClick={timer.clearAlert}><X size={17}/></button></div>}
      {locked ? <PasscodeGate onSuccess={() => {setLocked(false); reload();}}/> : !data ? loading ? <PageSkeleton label={t('header.loadingDay')}/> : <Empty icon={CircleAlert} title={t('header.offlineTitle')} text={issue || t('header.offlineText')} action={<button type="button" className="button secondary" onClick={reload}><RotateCw size={16}/>{t('common.retryShort')}</button>}/> : <>
        {issue && <div className="notice top-notice" role="alert"><CircleAlert size={19}/><span>{issue}</span><button type="button" className="text-button" onClick={reload}>{t('common.retryAction')}</button></div>}
        <div key={`${page}-${weekTick}`} className={`page-enter${enterShift === 'none' ? '' : ` from-${enterShift}`}`}>
        {page === 'home' && <Dashboard
          date={date}
          data={visible}
          toggle={toggleTask}
          track={trackToday}
          onNewTask={newTask}
          onNewNote={newNote}
          onStartFocus={startFocus}
          saveNote={noteMutation.save}
          onEvening={openEvening}
          lastExport={lastExport}
          onExport={exportNow}
          pending={outbox.length}
          onSync={syncNow}
        />}
        {page === 'tasks' && <Tasks tasks={visible.tasks} date={date} mutation={taskMutation} seed={seed}/>}
        {page === 'notes' && <Notes notes={visible.notes} tasks={visible.tasks} mutation={noteMutation} seed={seed}/>}
        {page === 'habits' && <Habits habits={visible.habits} date={date} mutation={habitMutation}/>}
        {page === 'focus' && <Focus timer={timer} date={date} tasks={visible.tasks} settings={data.timerSettings} sessions={visible.sessions} mutation={focusMutation}/>}
        {page === 'stats' && <Suspense fallback={<div className="loading panel" role="status"><LoaderCircle className="spin" size={22}/>{t('common.loading')}</div>}><Stats date={date} data={visible}/></Suspense>}
        </div>
      </>}
      {showDataMenu && (
        <DataMenu
          busy={exporting || importing}
          date={date}
          lastSync={lastSync}
          pending={outbox.length}
          onSync={() => {reload(); void flushOutbox();}}
          onWeekStartChange={() => setWeekTick((value) => value + 1)}
          onPasscode={() => {setShowDataMenu(false); setShowPasscode(true);}}
          onClose={() => setShowDataMenu(false)}
          onBackups={() => {setShowDataMenu(false); setShowBackups(true);}}
          onExport={() => {setShowDataMenu(false); void exportBackup();}}
          onImport={() => {setShowDataMenu(false); fileInputRef.current?.click();}}
        />
      )}
      {showPasscode && <PasscodeDialog
        onClose={() => setShowPasscode(false)}
        onLocked={() => {clearSnapshot(); setData(null); setLocked(true); setWeakPasscode(false); setPasscodeNotice(true);}}
      />}
      {showBackups && (
        <Suspense fallback={null}><Backups
          onClose={() => setShowBackups(false)}
          onRestored={(message) => {setShowBackups(false); notify('success', message); reload();}}
        /></Suspense>
      )}
      {quick?.kind === 'task' && (
        <TaskEditor initialStatus="today" initialTitle={quick.title} onClose={() => setQuick(null)} save={taskMutation.save}/>
      )}
      {quick?.kind === 'note' && (
        <NoteEditor initialTitle={quick.title} initialBody={quick.body} tasks={visible.tasks} onClose={() => setQuick(null)} save={noteMutation.save}/>
      )}
      {palette && !locked && data && (
        <CommandPalette
          data={visible}
          onClose={() => setPalette(false)}
          onNewTask={(title) => setQuick({kind: 'task', title: title || undefined})}
          onNewNote={(title) => setQuick({kind: 'note', title: title || undefined})}
          onStartFocus={startFocus}
          onNavigate={(hash) => {location.hash = hash;}}
          onSearch={(hash, query) => {setSeed({text: query, at: Date.now()}); location.hash = hash;}}
        />
      )}
      {evening && (
        <EveningReview date={date} save={noteMutation.save} onClose={() => setEvening(false)}/>
      )}
      {pendingImport && (
        <Modal title={t('backup.confirmTitle')} onClose={() => !importing && setPendingImport(null)}>
          <div className="form-stack">
            <p style={{margin: 0}}>{t('backup.confirmPrefix')} <strong>{pendingImport.fileName}</strong>{t('backup.confirmSuffix')}</p>
            <ul style={{margin: 0, paddingInlineStart: 20}}>
              <li>{t('nav.tasks')}: <strong>{numeral(pendingImport.counts.tasks, locale)}</strong></li>
              <li>{t('nav.notes')}: <strong>{numeral(pendingImport.counts.notes, locale)}</strong></li>
              <li>{t('nav.habits')}: <strong>{numeral(pendingImport.counts.habits, locale)}</strong></li>
              <li>{t('back.sessions')}: <strong>{numeral(pendingImport.counts.sessions, locale)}</strong></li>
            </ul>
            {pendingImport.exportedAt && <p className="muted" style={{margin: 0}}>{t('backup.exportedAt')} {pendingImport.exportedAt}</p>}
            <p className="muted" style={{margin: 0}}>{t('backup.importSafeHint')}</p>
            <DangerConfirm id="import-confirm" word={t('confirm.word')} value={importWord} onChange={setImportWord}/>
            <div className="form-actions">
              <button type="button" className="button secondary" onClick={() => {setPendingImport(null); setImportWord('');}} disabled={importing}>{t('common.cancel')}</button>
              <button type="button" className="button primary" onClick={() => void confirmImport()} disabled={importing || !confirmMatches(importWord, t('confirm.word'))}>
                {importing ? <><LoaderCircle className="spin" size={16}/>{t('backup.importing')}</> : t('backup.confirmAction')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
    {!locked && (
      <nav className="bottom-nav" aria-label={t('nav.label')}><div className="nav-inner shell">
        {links.map(({id, label, short, icon: Icon}) => <a key={id} href={`#${id}`} aria-label={id === 'focus' && timer.running ? `${t(label)} — ${t('nav.running')}` : t(label)} title={t(label)} aria-current={page === id ? 'page' : undefined}><span className="nav-icon"><Icon size={22} strokeWidth={page === id ? 2.3 : 1.8}/>{id === 'focus' && timer.running && <i aria-label={t('nav.running')}/>}</span><span>{t(short)}</span></a>)}
      </div></nav>
    )}
  </>;
}

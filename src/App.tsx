import {useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {BellRing, CircleAlert, ClipboardList, Database, Download, EllipsisVertical, FileDown, FileUp, House, KeyRound, LoaderCircle, LogOut, NotebookPen, RotateCw, Sprout, Timer, X, type LucideIcon} from 'lucide-react';
import {api, authStatus, clearAuthToken, loginWithPasscode, logoutSession, listFor, putRow, ApiError, type Data, type Habit, type HabitInput, type Note, type NoteInput, type Session, type Task, type TaskInput, type TimerSettings} from './api';
import {Backups} from './Backups';
import {DataMenu} from './DataMenu';
import {Dashboard} from './Dashboard';
import {TaskEditor, Tasks} from './Tasks';
import {NoteEditor, Notes} from './Notes';
import {Habits} from './Habits';
import {Focus} from './Focus';
import {dayKey, numeral} from './time';
import {usePomodoro} from './timer';
import {Empty, FormError, Modal, SubmitButton, useSubmit} from './ui';
import {errorText} from './feedback';
import {LanguagePicker} from './LanguagePicker';
import {t as translate, type Key} from './i18n';
import {useT} from './i18n/provider';
import {BrandMark} from './logo';
import {Splash} from './Splash';
import {NoticeList, useNotices} from './notices';

type Page = 'home' | 'tasks' | 'notes' | 'habits' | 'focus';
const links: {id: Page; label: Key; short: Key; icon: LucideIcon}[] = [
  {id: 'home', label: 'nav.home', short: 'nav.short.home', icon: House}, {id: 'tasks', label: 'nav.tasks', short: 'nav.short.tasks', icon: ClipboardList},
  {id: 'notes', label: 'nav.notes', short: 'nav.short.notes', icon: NotebookPen}, {id: 'habits', label: 'nav.habits', short: 'nav.short.habits', icon: Sprout},
  {id: 'focus', label: 'nav.focus', short: 'nav.short.focus', icon: Timer},
];
const readPage = () => links.find(({id}) => `#${id}` === location.hash)?.id ?? 'home';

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
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [weakPasscode, setWeakPasscode] = useState(false);
  const [passcodeNotice, setPasscodeNotice] = useState(true);
  const [showBackups, setShowBackups] = useState(false);
  const [showDataMenu, setShowDataMenu] = useState(false);
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [quick, setQuick] = useState<'task' | 'note' | null>(null);
  const {notify} = useNotices();
  const {t, locale} = useT();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportRef = useRef(false);
  const importRef = useRef(false);
  const reload = () => setRevision((value) => value + 1);
  const mutate = useCallback((f: (before: Data) => Data) => setData((before) => before ? f(before) : before), []);
  const addSession = useCallback((session: Session) => mutate((before) => ({...before, sessions: putRow(before.sessions, session)})), [mutate]);
  const timer = usePomodoro(addSession);

  const handleApiError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      clearAuthToken();
      setData(null);
      setLocked(true);
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    const route = () => {setPage(readPage()); window.scrollTo({top: 0, behavior: 'instant'});};
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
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
      } catch (error) {
        if (controller.signal.aborted) return;
        if (handleApiError(error)) return;
        setIssue(error instanceof Error ? error.message : t('header.loadFailed'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [date, revision, handleApiError, t]);
  useEffect(() => {
    const reconnect = () => setRevision((value) => value + 1);
    window.addEventListener('online', reconnect);
    return () => window.removeEventListener('online', reconnect);
  }, []);

  const logout = async () => {
    await logoutSession();
    setData(null);
    setLocked(true);
  };

  const exportBackup = async () => {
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
      notify('success', t('backup.exported', {file: fileName}));
    } catch (error) {
      if (handleApiError(error)) return;
      notify('error', errorText(error, 'backup.exportFailed', locale));
    } finally {
      exportRef.current = false;
      setExporting(false);
    }
  };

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
    try {
      const result = await api<{imported: boolean; summary: ImportSummary}>(
        listFor('/backup/import', date),
        'POST',
        pendingImport.payload
      );
      setPendingImport(null);
      reload();
      const s = result.summary;
      notify('success', t('backup.imported', {tasks: s.tasksCount, notes: s.notesCount, habits: s.habitsCount, sessions: s.sessionsCount}));
    } catch (error) {
      if (handleApiError(error)) {
        setPendingImport(null);
        return;
      }
      notify('error', errorText(error, 'backup.importFailed', locale));
    } finally {
      importRef.current = false;
      setImporting(false);
    }
  };

  const syncTask = (task: Task) => {mutate((before) => ({...before, tasks: putRow(before.tasks, task)})); return task;};
  const toggleTask = async (task: Task) => {
    try {
      return syncTask(await api<Task>(`/tasks/${task.id}`, 'PATCH', {status: task.status === 'done' ? (task.dueDate && task.dueDate > date ? 'upcoming' : 'today') : 'done', date}));
    } catch (error) {
      if (handleApiError(error)) throw error;
      throw error;
    }
  };
  const taskMutation = {
    toggle: toggleTask,
    async save(input: TaskInput, id?: number) {
      try {
        return syncTask(await api<Task>(id ? `/tasks/${id}` : '/tasks', id ? 'PATCH' : 'POST', {...input, date}));
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
    async remove(id: number) {
      try {
        await api(`/tasks/${id}`, 'DELETE');
        mutate((before) => ({...before, tasks: before.tasks.filter((item) => item.id !== id)}));
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
  };
  const noteMutation = {
    async save(input: NoteInput, id?: number) {
      try {
        const note = await api<Note>(id ? `/notes/${id}` : '/notes', id ? 'PATCH' : 'POST', input);
        mutate((before) => ({...before, notes: putRow(before.notes, note)}));
        return note;
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
    async remove(id: number) {
      try {
        await api(`/notes/${id}`, 'DELETE');
        mutate((before) => ({...before, notes: before.notes.filter((item) => item.id !== id)}));
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
  };
  const syncHabit = (habit: Habit) => {mutate((before) => ({...before, habits: putRow(before.habits, habit)})); return habit;};
  const trackHabit = async (id: number, checkDate: string, done: boolean) => {
    try {
      return syncHabit(await api<Habit>(listFor(`/habits/${id}/completions/${checkDate}`, date), 'PUT', {done}));
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  };
  const habitMutation = {
    track: (habit: Habit, checked: string, done: boolean) => trackHabit(habit.id, checked, done),
    async save(input: HabitInput, id?: number) {
      try {
        return syncHabit(await api<Habit>(listFor(id ? `/habits/${id}` : '/habits', date), id ? 'PATCH' : 'POST', input));
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
    async remove(id: number) {
      try {
        await api(`/habits/${id}`, 'DELETE');
        mutate((before) => ({...before, habits: before.habits.filter((item) => item.id !== id)}));
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
  };
  const focusMutation = {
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
      try {
        await api(`/sessions/${encodeURIComponent(id)}`, 'DELETE');
        mutate((before) => ({...before, sessions: before.sessions.filter((item) => item.id !== id)}));
      } catch (error) {
        handleApiError(error);
        throw error;
      }
    },
    async complete(taskId: number) {
      const task = data?.tasks.find((item) => item.id === taskId);
      if (task) await toggleTask(task);
    },
  };
  return <>
    <Splash/>
    <a href="#content" className="skip-link" onClick={(event) => {event.preventDefault(); document.getElementById('content')?.focus();}}>{t('app.skip')}</a>
    <header className="app-header shell flex items-center justify-between gap-4">
      <Brand/>
      <div className="header-actions">
        {!locked && data && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{display: 'none'}}
              onChange={(event) => void onFileSelected(event)}
            />
            <div className="desktop-actions">
              <button type="button" className="button secondary" onClick={() => void exportBackup()} disabled={exporting || importing} title={t('header.exportTitle')}>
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
      <NoticeList/>
      {weakPasscode && passcodeNotice && !locked && (
        <div className="notice top-notice" role="alert">
          <KeyRound size={19}/>
          <span>{t('header.weakPrefix')} <code>LIFE_OS_PASSCODE</code> {t('header.weakSuffix')}</span>
          <button type="button" className="icon-button" aria-label={t('common.hideNotice')} onClick={() => setPasscodeNotice(false)}><X size={17}/></button>
        </div>
      )}
      {timer.alert && page !== 'focus' && <div className="notice success top-notice" role="status"><BellRing size={19}/><span>{t(timer.alert)}</span><button type="button" className="icon-button" aria-label={t('common.hideNotice')} onClick={timer.clearAlert}><X size={17}/></button></div>}
      {locked ? <PasscodeGate onSuccess={() => {setLocked(false); reload();}}/> : !data ? loading ? <div className="loading panel" role="status"><LoaderCircle className="spin" size={22}/>{t('header.loadingDay')}</div> : <Empty icon={CircleAlert} title={t('header.offlineTitle')} text={issue || t('header.offlineText')} action={<button type="button" className="button secondary" onClick={reload}><RotateCw size={16}/>{t('common.retryShort')}</button>}/> : <>
        {issue && <div className="notice top-notice" role="alert"><CircleAlert size={19}/><span>{issue}</span><button type="button" className="text-button" onClick={reload}>{t('common.retryAction')}</button></div>}
        {page === 'home' && <Dashboard
          date={date}
          data={data}
          toggle={toggleTask}
          track={(id, done) => trackHabit(id, date, done)}
          onNewTask={() => setQuick('task')}
          onNewNote={() => setQuick('note')}
          onStartFocus={() => {if (!timer.running) timer.start(data.timerSettings.focusMinutes); location.hash = '#focus';}}
          saveNote={noteMutation.save}
        />}
        {page === 'tasks' && <Tasks tasks={data.tasks} date={date} mutation={taskMutation}/>}
        {page === 'notes' && <Notes notes={data.notes} mutation={noteMutation}/>}
        {page === 'habits' && <Habits habits={data.habits} date={date} mutation={habitMutation}/>}
        {page === 'focus' && <Focus timer={timer} date={date} tasks={data.tasks} settings={data.timerSettings} sessions={data.sessions} mutation={focusMutation}/>}
      </>}
      {showDataMenu && (
        <DataMenu
          busy={exporting || importing}
          onClose={() => setShowDataMenu(false)}
          onBackups={() => {setShowDataMenu(false); setShowBackups(true);}}
          onExport={() => {setShowDataMenu(false); void exportBackup();}}
          onImport={() => {setShowDataMenu(false); fileInputRef.current?.click();}}
        />
      )}
      {showBackups && (
        <Backups
          onClose={() => setShowBackups(false)}
          onRestored={(message) => {setShowBackups(false); notify('success', message); reload();}}
        />
      )}
      {quick === 'task' && (
        <TaskEditor initialStatus="today" onClose={() => setQuick(null)} save={taskMutation.save}/>
      )}
      {quick === 'note' && (
        <NoteEditor onClose={() => setQuick(null)} save={noteMutation.save}/>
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
            <div className="form-actions">
              <button type="button" className="button secondary" onClick={() => setPendingImport(null)} disabled={importing}>{t('common.cancel')}</button>
              <button type="button" className="button primary" onClick={() => void confirmImport()} disabled={importing}>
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

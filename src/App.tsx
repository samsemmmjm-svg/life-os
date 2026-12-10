import {useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {BellRing, CircleAlert, ClipboardList, Database, Download, EllipsisVertical, FileDown, FileUp, House, KeyRound, LoaderCircle, LogOut, NotebookPen, RotateCw, Sprout, Timer, X, type LucideIcon} from 'lucide-react';
import {api, authStatus, clearAuthToken, loginWithPasscode, logoutSession, listFor, putRow, ApiError, type Data, type Habit, type HabitInput, type Note, type NoteInput, type Session, type Task, type TaskInput, type TimerSettings} from './api';
import {Backups} from './Backups';
import {DataMenu} from './DataMenu';
import {Dashboard} from './Dashboard';
import {Tasks} from './Tasks';
import {Notes} from './Notes';
import {Habits} from './Habits';
import {Focus} from './Focus';
import {dayKey} from './time';
import {usePomodoro} from './timer';
import {Empty, Modal} from './ui';

type Page = 'home' | 'tasks' | 'notes' | 'habits' | 'focus';
const links: {id: Page; title: string; icon: LucideIcon}[] = [
  {id: 'home', title: 'الرئيسية', icon: House}, {id: 'tasks', title: 'المهام', icon: ClipboardList},
  {id: 'notes', title: 'الملاحظات', icon: NotebookPen}, {id: 'habits', title: 'العادات', icon: Sprout},
  {id: 'focus', title: 'التركيز', icon: Timer},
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
    throw new Error('الملف المحدد ليس ملف JSON صالحًا.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('بنية ملف النسخة الاحتياطية غير صالحة.');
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
  return <><button type="button" className="button secondary install" aria-label="تثبيت التطبيق" title="تثبيت التطبيق" onClick={() => void show()}><Download size={17}/><span className="install-label">تثبيت</span></button>
    {showHelp && <Modal title="تثبيت مسار على الهاتف" onClose={() => setShowHelp(false)}><div className="form-stack">
      <p>افتح مسار في Chrome على هاتفك. من قائمة المتصفح اختر <strong>تثبيت التطبيق</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.</p>
      <p className="muted">شغّل الخادم في Termux عند استخدام التطبيق. التثبيت لا يشغّل الخادم تلقائيًا.</p>
      <div className="form-actions"><button type="button" className="button primary" onClick={() => setShowHelp(false)}>تم</button></div>
    </div></Modal>}
  </>;
}

function Brand() {
  return <a className="brand" href="#home" aria-label="مسار — الرئيسية"><span className="brand-icon" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><path d="M8 26h9l5-13h10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/><circle cx="32" cy="26" r="2.3" fill="currentColor"/></svg></span><span><strong>مسار</strong><small>مساحة لتنظيم يومك</small></span></a>;
}

function PasscodeGate({onSuccess}: {onSuccess: () => void}) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!passcode.trim()) {
      setError('أدخل رمز الدخول أولاً.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await loginWithPasscode(passcode);
      setPasscode('');
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر التحقق من رمز الدخول.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="panel form-stack" style={{maxWidth: 420, margin: '2rem auto'}}>
      <div className="flex items-center gap-2">
        <KeyRound size={20}/>
        <h2 style={{margin: 0}}>قفل التطبيق</h2>
      </div>
      <p className="muted" style={{margin: 0}}>أدخل رمز الدخول للوصول إلى بياناتك المحمية في مسار.</p>
      {error && <div className="notice" role="alert"><CircleAlert size={18}/><span>{error}</span></div>}
      <form onSubmit={(event) => void submit(event)} className="form-stack">
        <label className="form-stack" style={{gap: 6}}>
          <span>رمز الدخول</span>
          <input
            type="password"
            value={passcode}
            onChange={(event) => setPasscode(event.target.value)}
            placeholder="أدخل الرمز"
            autoComplete="current-password"
            disabled={submitting}
            autoFocus
          />
        </label>
        <div className="form-actions">
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? <><LoaderCircle className="spin" size={16}/>جارٍ التحقق…</> : 'دخول'}
          </button>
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
  const [backupNotice, setBackupNotice] = useState<{type: 'success' | 'error'; text: string} | null>(null);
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
        setIssue(error instanceof Error ? error.message : 'تعذّر تحميل البيانات.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [date, revision, handleApiError]);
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
    setBackupNotice(null);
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
      setBackupNotice({type: 'success', text: `تم تصدير ${fileName} بنجاح. احفظ الملف خارج الهاتف.`});
    } catch (error) {
      if (handleApiError(error)) return;
      setBackupNotice({type: 'error', text: error instanceof Error ? error.message : 'تعذّر تصدير النسخة الاحتياطية.'});
    } finally {
      exportRef.current = false;
      setExporting(false);
    }
  };

  const onFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBackupNotice(null);
    try {
      const text = await file.text();
      setPendingImport(parseBackupPreview(file.name, text));
    } catch (error) {
      setBackupNotice({type: 'error', text: error instanceof Error ? error.message : 'تعذّر قراءة ملف النسخة الاحتياطية.'});
    }
  };

  const confirmImport = async () => {
    if (!pendingImport || importRef.current) return;
    importRef.current = true;
    setImporting(true);
    setBackupNotice(null);
    try {
      const result = await api<{imported: boolean; summary: ImportSummary}>(
        listFor('/backup/import', date),
        'POST',
        pendingImport.payload
      );
      setPendingImport(null);
      reload();
      const s = result.summary;
      setBackupNotice({
        type: 'success',
        text: `تم استيراد النسخة بنجاح (${s.tasksCount} مهام، ${s.notesCount} ملاحظات، ${s.habitsCount} عادات، ${s.sessionsCount} جلسات).`,
      });
    } catch (error) {
      if (handleApiError(error)) {
        setPendingImport(null);
        return;
      }
      setBackupNotice({type: 'error', text: error instanceof Error ? error.message : 'تعذّر استيراد النسخة الاحتياطية.'});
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
    <a href="#content" className="skip-link" onClick={(event) => {event.preventDefault(); document.getElementById('content')?.focus();}}>انتقل إلى المحتوى</a>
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
              <button type="button" className="button secondary" onClick={() => void exportBackup()} disabled={exporting || importing} title="تصدير نسخة احتياطية JSON">
                {exporting ? <LoaderCircle className="spin" size={17}/> : <FileDown size={17}/>}
                <span>تصدير</span>
              </button>
              <button type="button" className="button secondary" onClick={() => fileInputRef.current?.click()} disabled={exporting || importing} title="استيراد نسخة احتياطية JSON">
                {importing ? <LoaderCircle className="spin" size={17}/> : <FileUp size={17}/>}
                <span>استيراد</span>
              </button>
              <button type="button" className="button secondary" onClick={() => setShowBackups(true)} disabled={exporting || importing} title="النسخ الاحتياطية التلقائية والاستعادة">
                <Database size={17}/>
                <span>النسخ</span>
              </button>
            </div>
            <button
              type="button"
              className="icon-button header-menu"
              aria-label="إدارة البيانات والنسخ"
              aria-haspopup="dialog"
              title="البيانات والنسخ"
              disabled={exporting || importing}
              onClick={() => setShowDataMenu(true)}
            >
              <EllipsisVertical size={20}/>
            </button>
          </>
        )}
        <Install/>
        {!locked && data && (
          <button type="button" className="button secondary logout" aria-label="تسجيل الخروج" title="تسجيل الخروج" onClick={() => void logout()}>
            <LogOut size={17}/>
            <span className="logout-label">خروج</span>
          </button>
        )}
      </div>
    </header>
    <main id="content" className="shell main-shell" tabIndex={-1}>
      {backupNotice && (
        <div className={`notice ${backupNotice.type === 'success' ? 'success' : ''} top-notice`} role={backupNotice.type === 'error' ? 'alert' : 'status'}>
          <CircleAlert size={19}/>
          <span>{backupNotice.text}</span>
          <button type="button" className="icon-button" aria-label="إخفاء التنبيه" onClick={() => setBackupNotice(null)}><X size={17}/></button>
        </div>
      )}
      {weakPasscode && passcodeNotice && !locked && (
        <div className="notice top-notice" role="alert">
          <KeyRound size={19}/>
          <span>تستخدم رمز الدخول الافتراضي. اضبط <code>LIFE_OS_PASSCODE</code> برمز من 8 أحرف على الأقل قبل فتح التطبيق لشبكة مشتركة.</span>
          <button type="button" className="icon-button" aria-label="إخفاء التنبيه" onClick={() => setPasscodeNotice(false)}><X size={17}/></button>
        </div>
      )}
      {timer.alert && page !== 'focus' && <div className="notice success top-notice" role="status"><BellRing size={19}/><span>{timer.alert}</span><button type="button" className="icon-button" aria-label="إخفاء التنبيه" onClick={timer.clearAlert}><X size={17}/></button></div>}
      {locked ? <PasscodeGate onSuccess={() => {setLocked(false); reload();}}/> : !data ? loading ? <div className="loading panel" role="status"><LoaderCircle className="spin" size={22}/>جارٍ تحميل يومك…</div> : <Empty icon={CircleAlert} title="تعذّر الاتصال بالخادم المحلي" text={issue || 'شغّل التطبيق ثم أعد المحاولة.'} action={<button type="button" className="button secondary" onClick={reload}><RotateCw size={16}/>إعادة المحاولة</button>}/> : <>
        {issue && <div className="notice top-notice" role="alert"><CircleAlert size={19}/><span>{issue}</span><button type="button" className="text-button" onClick={reload}>أعد المحاولة</button></div>}
        {page === 'home' && <Dashboard date={date} data={data} toggle={toggleTask} track={(id, done) => trackHabit(id, date, done)}/>}
        {page === 'tasks' && <Tasks tasks={data.tasks} mutation={taskMutation}/>}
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
          onRestored={(message) => {setShowBackups(false); setBackupNotice({type: 'success', text: message}); reload();}}
        />
      )}
      {pendingImport && (
        <Modal title="تأكيد استيراد النسخة الاحتياطية" onClose={() => !importing && setPendingImport(null)}>
          <div className="form-stack">
            <p style={{margin: 0}}>سيتم استبدال بياناتك الحالية بمحتوى الملف <strong>{pendingImport.fileName}</strong>. يُفضّل تصدير نسخة احتياطية حالية أولاً إذا لم تفعل.</p>
            <ul style={{margin: 0, paddingInlineStart: 20}}>
              <li>المهام: <strong>{pendingImport.counts.tasks}</strong></li>
              <li>الملاحظات: <strong>{pendingImport.counts.notes}</strong></li>
              <li>العادات: <strong>{pendingImport.counts.habits}</strong></li>
              <li>الجلسات: <strong>{pendingImport.counts.sessions}</strong></li>
            </ul>
            {pendingImport.exportedAt && <p className="muted" style={{margin: 0}}>تاريخ التصدير: {pendingImport.exportedAt}</p>}
            <div className="form-actions">
              <button type="button" className="button secondary" onClick={() => setPendingImport(null)} disabled={importing}>إلغاء</button>
              <button type="button" className="button primary" onClick={() => void confirmImport()} disabled={importing}>
                {importing ? <><LoaderCircle className="spin" size={16}/>جارٍ الاستيراد…</> : 'تأكيد الاستبدال'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
    {!locked && (
      <nav className="bottom-nav" aria-label="التنقل الرئيسي"><div className="nav-inner shell">
        {links.map(({id, title, icon: Icon}) => <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}><span className="nav-icon"><Icon size={22} strokeWidth={page === id ? 2.3 : 1.8}/>{id === 'focus' && timer.running && <i aria-label="جلسة جارية"/>}</span><span>{title}</span></a>)}
      </div></nav>
    )}
  </>;
}

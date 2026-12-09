import {useCallback, useEffect, useState} from 'react';
import {BellRing, CircleAlert, ClipboardList, Download, House, LoaderCircle, NotebookPen, RotateCw, Sprout, Timer, X, type LucideIcon} from 'lucide-react';
import {api, listFor, putRow, type Data, type Habit, type HabitInput, type Note, type NoteInput, type Session, type Task, type TaskInput, type TimerSettings} from './api';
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
  return <><button type="button" className="button secondary install" onClick={() => void show()}><Download size={17}/>تثبيت</button>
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

export default function App() {
  const [page, setPage] = useState<Page>(readPage);
  const [date, setDate] = useState(dayKey);
  const [data, setData] = useState<Data | null>(null);
  const [issue, setIssue] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision((value) => value + 1);
  const mutate = useCallback((f: (before: Data) => Data) => setData((before) => before ? f(before) : before), []);
  const addSession = useCallback((session: Session) => mutate((before) => ({...before, sessions: putRow(before.sessions, session)})), [mutate]);
  const timer = usePomodoro(addSession);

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
    api<Data>(listFor('/bootstrap', date), 'GET', undefined, controller.signal).then((payload) => {
      setData(payload); setIssue('');
    }).catch((error) => {if (!controller.signal.aborted) setIssue(error.message);})
      .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [date, revision]);
  useEffect(() => {
    const reconnect = () => setRevision((value) => value + 1);
    window.addEventListener('online', reconnect);
    return () => window.removeEventListener('online', reconnect);
  }, []);

  const syncTask = (task: Task) => {mutate((before) => ({...before, tasks: putRow(before.tasks, task)})); return task;};
  const toggleTask = async (task: Task) => syncTask(await api<Task>(`/tasks/${task.id}`, 'PATCH', {status: task.status === 'done' ? (task.dueDate && task.dueDate > date ? 'upcoming' : 'today') : 'done', date}));
  const taskMutation = {
    toggle: toggleTask,
    async save(input: TaskInput, id?: number) {return syncTask(await api<Task>(id ? `/tasks/${id}` : '/tasks', id ? 'PATCH' : 'POST', {...input, date}));},
    async remove(id: number) {await api(`/tasks/${id}`, 'DELETE'); mutate((before) => ({...before, tasks: before.tasks.filter((item) => item.id !== id)}));},
  };
  const noteMutation = {
    async save(input: NoteInput, id?: number) {const note = await api<Note>(id ? `/notes/${id}` : '/notes', id ? 'PATCH' : 'POST', input); mutate((before) => ({...before, notes: putRow(before.notes, note)})); return note;},
    async remove(id: number) {await api(`/notes/${id}`, 'DELETE'); mutate((before) => ({...before, notes: before.notes.filter((item) => item.id !== id)}));},
  };
  const syncHabit = (habit: Habit) => {mutate((before) => ({...before, habits: putRow(before.habits, habit)})); return habit;};
  const trackHabit = async (id: number, checkDate: string, done: boolean) => syncHabit(await api<Habit>(listFor(`/habits/${id}/completions/${checkDate}`, date), 'PUT', {done}));
  const habitMutation = {
    track: (habit: Habit, checked: string, done: boolean) => trackHabit(habit.id, checked, done),
    async save(input: HabitInput, id?: number) {return syncHabit(await api<Habit>(listFor(id ? `/habits/${id}` : '/habits', date), id ? 'PATCH' : 'POST', input));},
    async remove(id: number) {await api(`/habits/${id}`, 'DELETE'); mutate((before) => ({...before, habits: before.habits.filter((item) => item.id !== id)}));},
  };
  const focusMutation = {
    async settings(input: TimerSettings) {const timerSettings = await api<TimerSettings>('/timer-settings', 'PATCH', input); mutate((before) => ({...before, timerSettings})); return timerSettings;},
    async edit(id: string, label: string) {const session = await api<Session>(`/sessions/${encodeURIComponent(id)}`, 'PATCH', {label}); addSession(session); return session;},
    async remove(id: string) {await api(`/sessions/${encodeURIComponent(id)}`, 'DELETE'); mutate((before) => ({...before, sessions: before.sessions.filter((item) => item.id !== id)}));},
  };
  return <>
    <a href="#content" className="skip-link" onClick={(event) => {event.preventDefault(); document.getElementById('content')?.focus();}}>انتقل إلى المحتوى</a>
    <header className="app-header shell flex items-center justify-between gap-4"><Brand/><Install/></header>
    <main id="content" className="shell main-shell" tabIndex={-1}>
      {timer.alert && page !== 'focus' && <div className="notice success top-notice" role="status"><BellRing size={19}/><span>{timer.alert}</span><button type="button" className="icon-button" aria-label="إخفاء التنبيه" onClick={timer.clearAlert}><X size={17}/></button></div>}
      {!data ? loading ? <div className="loading panel" role="status"><LoaderCircle className="spin" size={22}/>جارٍ تحميل يومك…</div> : <Empty icon={CircleAlert} title="تعذّر الاتصال بالخادم المحلي" text={issue || 'شغّل التطبيق ثم أعد المحاولة.'} action={<button type="button" className="button secondary" onClick={reload}><RotateCw size={16}/>إعادة المحاولة</button>}/> : <>
        {issue && <div className="notice top-notice" role="alert"><CircleAlert size={19}/><span>{issue}</span><button type="button" className="text-button" onClick={reload}>أعد المحاولة</button></div>}
        {page === 'home' && <Dashboard date={date} data={data} toggle={toggleTask} track={(id, done) => trackHabit(id, date, done)}/>}
        {page === 'tasks' && <Tasks tasks={data.tasks} mutation={taskMutation}/>}
        {page === 'notes' && <Notes notes={data.notes} mutation={noteMutation}/>}
        {page === 'habits' && <Habits habits={data.habits} date={date} mutation={habitMutation}/>}
        {page === 'focus' && <Focus timer={timer} settings={data.timerSettings} sessions={data.sessions} mutation={focusMutation}/>}
      </>}
    </main>
    <nav className="bottom-nav" aria-label="التنقل الرئيسي"><div className="nav-inner shell">
      {links.map(({id, title, icon: Icon}) => <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}><span className="nav-icon"><Icon size={22} strokeWidth={page === id ? 2.3 : 1.8}/>{id === 'focus' && timer.running && <i aria-label="جلسة جارية"/>}</span><span>{title}</span></a>)}
    </div></nav>
  </>;
}

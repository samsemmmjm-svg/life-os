import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {BellRing, CircleAlert, ClipboardList, Download, House, KeyRound, LoaderCircle, LogOut, NotebookPen, RotateCw, Sprout, Timer, X, type LucideIcon} from 'lucide-react';
import {api, authStatus, clearAuthToken, loginWithPasscode, logoutSession, listFor, putRow, ApiError, type Data, type Habit, type HabitInput, type Note, type NoteInput, type Session, type Task, type TaskInput, type TimerSettings} from './api';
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
  const [revision, setRevision] = useState(0);
  const reload = () => setRevision((value) => value + 1);
  const mutate = useCallback((f: (before: Data) => Data) => setData((before) => before ? f(before) :

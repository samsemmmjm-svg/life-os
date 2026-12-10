import {useState} from 'react';
import {BellRing, Coffee, History, Link2, Pause, Pencil, Play, RotateCcw, Settings2, Timer as TimerIcon, Trash2, TriangleAlert, X} from 'lucide-react';
import {kindName, type Session, type SessionKind, type Task, type TimerSettings} from './api';
import {savedText, taskToggleText} from './feedback';
import {weekStats} from './stats';
import {formatClock, numeral, shortDay, timerClock} from './time';
import {orderTasks} from './Tasks';
import {type Timer} from './timer';
import {ConfirmDelete, Empty, form, FormError, Label, Modal, SectionTitle, SubmitButton, useSubmit} from './ui';

type Mutation = {
  settings: (input: TimerSettings) => Promise<TimerSettings>;
  edit: (id: string, label: string) => Promise<Session>;
  remove: (id: string) => Promise<unknown>;
  complete: (taskId: number) => Promise<unknown>;
};
const durationFor = (kind: SessionKind, settings: TimerSettings) => kind === 'focus' ? settings.focusMinutes : settings.breakMinutes;
const isOpen = (task: Task) => task.status !== 'done';

function Settings({settings, save, onClose}: {settings: TimerSettings; save: Mutation['settings']; onClose: () => void}) {
  const submit = useSubmit(onClose);
  return <Modal title="إعدادات المؤقت" onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {const fields = form(event); void submit.run(() => save({focusMinutes: Number(fields.get('focus')), breakMinutes: Number(fields.get('break'))}), savedText('settings', 'updated'));}}>
      <Label id="focus-minutes" text="دقائق التركيز"><input id="focus-minutes" name="focus" type="number" inputMode="numeric" min={1} max={180} required defaultValue={settings.focusMinutes} autoFocus/></Label>
      <Label id="break-minutes" text="دقائق الاستراحة"><input id="break-minutes" name="break" type="number" inputMode="numeric" min={1} max={60} required defaultValue={settings.breakMinutes}/></Label>
      <p className="muted">تُطبّق المدد الجديدة على الجلسة التالية، ولا تغيّر جلسة جارية.</p>
      <FormError error={submit.error}/><div className="form-actions"><SubmitButton busy={submit.busy}>حفظ الإعدادات</SubmitButton><button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>إلغاء</button></div>
    </form>
  </Modal>;
}

function SessionEditor({session, save, onClose}: {session: Session; save: Mutation['edit']; onClose: () => void}) {
  const submit = useSubmit(onClose);
  return <Modal title="تعديل اسم الجلسة" onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {const values = form(event); void submit.run(() => save(session.id, String(values.get('label')).trim()), savedText('session', 'updated'));}}>
      <Label id="session-label" text="اسم الجلسة (اختياري)"><input id="session-label" name="label" dir="auto" defaultValue={session.label} maxLength={120} autoFocus/></Label>
      <FormError error={submit.error}/><div className="form-actions"><SubmitButton busy={submit.busy}>حفظ الاسم</SubmitButton><button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>إلغاء</button></div>
    </form>
  </Modal>;
}

export function Focus({timer, date, tasks, settings, sessions, mutation}: {timer: Timer; date: string; tasks: Task[]; settings: TimerSettings; sessions: Session[]; mutation: Mutation}) {
  const [config, setConfig] = useState(false);
  const [edit, setEdit] = useState<Session | null>(null);
  const [deleting, setDeleting] = useState<Session | null>(null);
  const [switchTo, setSwitchTo] = useState<SessionKind | null>(null);
  const [all, setAll] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const finish = useSubmit();
  const kind = timer.state.kind;
  const preset = durationFor(kind, settings);
  const fresh = !timer.state.id && timer.state.remaining !== 0;
  const remaining = fresh ? preset * 60_000 : timer.remaining;
  const total = (fresh ? preset : timer.state.minutes) * 60_000;
  const elapsed = Math.max(0, Math.min(100, 100 * (1 - remaining / total)));
  const circumference = 2 * Math.PI * 93;
  const clock = timerClock(remaining);
  const canAdjust = !timer.state.id;
  const locked = timer.state.id !== null;
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const linked = timer.state.taskId === null ? null : taskById.get(timer.state.taskId) ?? null;
  const candidates = tasks.filter((task) => isOpen(task) && (task.status === 'today' || (task.status === 'upcoming' && task.dueDate === date))).sort(orderTasks);
  const options = linked && !candidates.some(({id}) => id === linked.id) ? [linked, ...candidates] : candidates;
  const week = weekStats(sessions, tasks, date);
  const finishedTask = timer.state.kind === 'focus' && !locked && timer.state.remaining === 0 && linked && isOpen(linked) ? linked : null;
  const titleOf = (session: Session) => {
    if (session.label) return session.label;
    const task = session.taskId === null ? undefined : taskById.get(session.taskId);
    return task ? task.title : `جلسة ${kindName[session.kind]}`;
  };
  const switchMode = (mode: SessionKind) => {
    if (mode === kind) return;
    if (!canAdjust) setSwitchTo(mode);
    else timer.reset(mode, durationFor(mode, settings));
  };
  const ordered = [...sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3"><div><h1>التركيز</h1><p>جلسة واحدة ومهمة واحدة في كل مرة.</p></div><button type="button" className="button secondary" onClick={() => setConfig(true)}><Settings2 size={18}/>الإعدادات</button></div>
    <p className="muted focus-week">هذا الأسبوع: {numeral(week.focusMinutes)} دقيقة تركيز · {numeral(week.focusSessions)} جلسة · {numeral(week.tasksDone)} مهمة مكتملة</p>
    <div className="panel focus-panel">
      <div className="segments timer-modes" aria-label="نوع جلسة المؤقت">{(['focus', 'break'] as const).map((mode) => <button key={mode} type="button" aria-pressed={kind === mode} onClick={() => switchMode(mode)}>{mode === 'focus' ? <TimerIcon size={18}/> : <Coffee size={18}/>} {kindName[mode]}</button>)}</div>
      <div className="focus-task"><Label id="focus-task" text="المهمة المرتبطة" hint={locked ? 'لا يمكن تغيير المهمة أثناء جلسة جارية أو موقوفة مؤقتًا.' : 'اختياري: اختر المهمة التي تعمل عليها الآن.'}>
        <select id="focus-task" value={timer.state.taskId ?? ''} disabled={locked} onChange={(event) => timer.linkTask(event.target.value ? Number(event.target.value) : null)}>
          <option value="">بدون مهمة</option>
          {timer.state.taskId !== null && !taskById.has(timer.state.taskId) && <option value={timer.state.taskId}>مهمة محذوفة</option>}
          {options.map((task) => <option key={task.id} value={task.id}>{task.status === 'done' ? `${task.title} (مكتملة)` : task.title}</option>)}
        </select>
      </Label></div>
      <div className="dial" style={{color: kind === 'focus' ? 'var(--accent)' : 'var(--amber)'}}>
        <svg viewBox="0 0 216 216" aria-hidden="true"><circle cx="108" cy="108" r="93" fill="none" stroke="var(--track)" strokeWidth="7"/><circle cx="108" cy="108" r="93" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - elapsed / 100)} transform="rotate(-90 108 108)" opacity={elapsed > 0 ? 1 : 0}/></svg>
        <div className="dial-copy"><span className="timer-value" dir="ltr" role="timer" aria-label={`الوقت المتبقي ${clock}`}>{clock}</span><span>{remaining === 0 ? 'انتهت الجلسة' : timer.running ? 'الجلسة جارية' : timer.state.id ? 'متوقف مؤقتًا' : `جاهز لـ${kindName[kind]}`}</span></div>
      </div>
      <div className="timer-actions"><button type="button" className="button primary" onClick={() => timer.running ? timer.pause() : timer.start(preset)}>{timer.running ? <Pause size={19}/> : <Play size={19}/>} {timer.running ? 'إيقاف مؤقت' : timer.state.id ? 'متابعة' : 'ابدأ الجلسة'}</button><button type="button" className="icon-button reset" aria-label="إعادة ضبط المؤقت" onClick={() => timer.state.id ? setSwitchTo(kind) : timer.reset(kind, preset)}><RotateCcw size={20}/></button></div>
      <p className="muted focus-note">يُحفظ سجل الجلسات المكتملة تلقائيًا. يُسمع التنبيه ما دام المتصفح يسمح بتشغيل الصوت.</p>
    </div>
    {timer.alert && <div className="notice success" role="status"><BellRing size={19}/><span>{timer.alert}</span>{finishedTask && <button type="button" className="text-button" disabled={finish.busy} onClick={() => void finish.run(() => mutation.complete(finishedTask.id), taskToggleText(true))}><Link2 size={15}/>{finish.busy ? 'جارٍ الحفظ…' : 'إكمال المهمة'}</button>}<button type="button" className="icon-button" onClick={timer.clearAlert} aria-label="إخفاء التنبيه"><X size={17}/></button></div>}
    <FormError error={finish.error}/>
    {timer.pendingCount > 0 && <div className="notice" role="status"><span>{timer.stuck ? 'تعذّر حفظ جلسة بعد عدة محاولات. أعد المحاولة أو تجاهلها.' : timer.saveError ? 'تعذّر حفظ جلسة. ستُحفظ عند عودة الخادم.' : 'جارٍ حفظ الجلسة…'}</span>{timer.stuck ? <><button type="button" className="text-button" onClick={timer.retry}>أعد المحاولة</button><button type="button" className="text-button" onClick={() => setDiscarding(true)}>تجاهل</button></> : timer.saveError && <button type="button" className="text-button" onClick={timer.retry}>أعد المحاولة</button>}</div>}
    <section className="content-stack">
      <SectionTitle title="سجل الجلسات" action={ordered.length > 8 ? <button type="button" className="text-button" onClick={() => setAll(!all)}>{all ? 'الأحدث فقط' : 'عرض الكل'}</button> : undefined}/>
      {ordered.length ? <ul className="items">{(all ? ordered : ordered.slice(0, 8)).map((session) => <li key={session.id} data-session-id={session.id} className="session-row panel"><span className="mini-icon">{session.kind === 'focus' ? <TimerIcon size={20}/> : <Coffee size={20}/>}</span><div className="min-w-0 grow"><h3 dir="auto">{titleOf(session)}</h3><p className="muted">{numeral(session.minutes)} د · {shortDay(session.date)} · {formatClock(session.endedAt)}</p></div><div className="row-actions"><button type="button" className="icon-button" aria-label="تعديل اسم الجلسة" onClick={() => setEdit(session)}><Pencil size={17}/></button><button type="button" className="icon-button destructive" aria-label="حذف الجلسة" onClick={() => setDeleting(session)}><Trash2 size={17}/></button></div></li>)}</ul> : <Empty icon={History} title="لا جلسات مسجّلة بعد" text="أكمل جلسة ليظهر وقتها هنا وفي ملخّص اليوم."/>}
    </section>
    {config && <Settings settings={settings} save={mutation.settings} onClose={() => setConfig(false)}/>}
    {edit && <SessionEditor session={edit} save={mutation.edit} onClose={() => setEdit(null)}/>}
    {deleting && <ConfirmDelete name={titleOf(deleting)} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)} success={savedText('session', 'deleted')}/>}
    {discarding && <Modal title="تجاهل الجلسة غير المحفوظة؟" tone="danger" onClose={() => setDiscarding(false)}><div className="form-stack"><div className="notice" role="alert"><TriangleAlert size={19}/><span>ستُحذف الجلسة التي تعذّر حفظها نهائيًا ولن تظهر في السجل.</span></div><div className="form-actions"><button className="button danger" type="button" onClick={() => {timer.discard(); setDiscarding(false);}}>تجاهل الجلسة</button><button className="button secondary" type="button" onClick={() => setDiscarding(false)}>إلغاء</button></div></div></Modal>}
    {switchTo && <Modal title="إنهاء الجلسة الحالية؟" onClose={() => setSwitchTo(null)}><div className="form-stack"><p className="muted">لن تُسجّل الجلسة غير المكتملة في السجل.</p><div className="form-actions"><button className="button danger" type="button" onClick={() => {timer.reset(switchTo, durationFor(switchTo, settings)); setSwitchTo(null);}}>إنهاء الجلسة</button><button className="button secondary" type="button" onClick={() => setSwitchTo(null)}>متابعة الحالية</button></div></div></Modal>}
  </div>;
}

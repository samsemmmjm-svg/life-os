import {memo, useState} from 'react';
import {BellRing, Coffee, History, Link2, Pause, Pencil, Play, RotateCcw, Search, Settings2, Timer as TimerIcon, Trash2, TriangleAlert, X} from 'lucide-react';
import {kindName, type Session, type SessionKind, type Task, type TimerSettings} from './api';
import {savedText, taskToggleText} from './feedback';
import {useT} from './i18n/provider';
import {weekStats} from './stats';
import {filterSessions} from './search';
import {readWeekStart, weekStartOf} from './weekStart';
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
  const {t, locale} = useT();
  const submit = useSubmit(onClose);
  return <Modal title={t('focus.settingsTitle')} onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {const fields = form(event); void submit.run(() => save({focusMinutes: Number(fields.get('focus')), breakMinutes: Number(fields.get('break'))}), savedText('settings', 'updated', locale));}}>
      <Label id="focus-minutes" text={t('focus.minutesField')}><input id="focus-minutes" name="focus" type="number" inputMode="numeric" min={1} max={180} required defaultValue={settings.focusMinutes} autoFocus/></Label>
      <Label id="break-minutes" text={t('focus.breakField')}><input id="break-minutes" name="break" type="number" inputMode="numeric" min={1} max={60} required defaultValue={settings.breakMinutes}/></Label>
      <p className="muted">{t('focus.settingsNote')}</p>
      <FormError error={submit.error}/><div className="form-actions"><SubmitButton busy={submit.busy}>{t('focus.saveSettings')}</SubmitButton><button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>{t('common.cancel')}</button></div>
    </form>
  </Modal>;
}

function SessionEditor({session, save, onClose}: {session: Session; save: Mutation['edit']; onClose: () => void}) {
  const {t, locale} = useT();
  const submit = useSubmit(onClose);
  return <Modal title={t('focus.editLabel')} onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {const values = form(event); void submit.run(() => save(session.id, String(values.get('label')).trim()), savedText('session', 'updated', locale));}}>
      <Label id="session-label" text={t('focus.labelField')}><input id="session-label" name="label" dir="auto" defaultValue={session.label} maxLength={120} autoFocus/></Label>
      <FormError error={submit.error}/><div className="form-actions"><SubmitButton busy={submit.busy}>{t('focus.saveName')}</SubmitButton><button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>{t('common.cancel')}</button></div>
    </form>
  </Modal>;
}

function FocusView({timer, date, tasks, settings, sessions, mutation}: {timer: Timer; date: string; tasks: Task[]; settings: TimerSettings; sessions: Session[]; mutation: Mutation}) {
  const {t, locale} = useT();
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
  const kindLabel = kindName(locale);
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const linked = timer.state.taskId === null ? null : taskById.get(timer.state.taskId) ?? null;
  const candidates = tasks.filter((task) => isOpen(task) && (task.status === 'today' || (task.status === 'upcoming' && task.dueDate === date))).sort(orderTasks);
  const options = linked && !candidates.some(({id}) => id === linked.id) ? [linked, ...candidates] : candidates;
  const week = weekStats(sessions, tasks, date, locale, weekStartOf(date, readWeekStart()));
  const finishedTask = timer.state.kind === 'focus' && !locked && timer.state.remaining === 0 && linked && isOpen(linked) ? linked : null;
  const titleOf = (session: Session) => {
    if (session.label) return session.label;
    const task = session.taskId === null ? undefined : taskById.get(session.taskId);
    return task ? task.title : t('focus.sessionOf', {kind: kindLabel[session.kind]});
  };
  const switchMode = (mode: SessionKind) => {
    if (mode === kind) return;
    if (!canAdjust) setSwitchTo(mode);
    else timer.reset(mode, durationFor(mode, settings));
  };
  const ordered = [...sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  const [query, setQuery] = useState('');
  const matching = filterSessions(ordered, query, locale, titleOf);
  const searching = query.trim().length > 0;
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3"><div><h1>{t('focus.title')}</h1><p>{t('focus.text')}</p></div><button type="button" className="button secondary" onClick={() => setConfig(true)}><Settings2 size={18}/>{t('focus.settings')}</button></div>
    <p className="muted focus-week">{t('focus.week', {minutes: numeral(week.focusMinutes, locale), sessions: numeral(week.focusSessions, locale), tasks: numeral(week.tasksDone, locale)})}</p>
    <div className="panel focus-panel">
      <div className="segments timer-modes" aria-label={t('focus.modesLabel')}>{(['focus', 'break'] as const).map((mode) => <button key={mode} type="button" aria-pressed={kind === mode} onClick={() => switchMode(mode)}>{mode === 'focus' ? <TimerIcon size={18}/> : <Coffee size={18}/>} {kindLabel[mode]}</button>)}</div>
      <div className="focus-task"><Label id="focus-task" text={t('focus.task')} hint={locked ? t('focus.taskHintLocked') : t('focus.taskHint')}>
        <select id="focus-task" value={timer.state.taskId ?? ''} disabled={locked} onChange={(event) => timer.linkTask(event.target.value ? Number(event.target.value) : null)}>
          <option value="">{t('focus.noTask')}</option>
          {timer.state.taskId !== null && !taskById.has(timer.state.taskId) && <option value={timer.state.taskId}>{t('focus.deletedTask')}</option>}
          {options.map((task) => <option key={task.id} value={task.id}>{task.status === 'done' ? t('focus.completedTitle', {title: task.title}) : task.title}</option>)}
        </select>
      </Label></div>
      <div className={`dial${timer.running ? ' is-running' : ''}`} style={{color: kind === 'focus' ? 'var(--accent)' : 'var(--amber)'}}>
        <svg viewBox="0 0 216 216" aria-hidden="true"><circle cx="108" cy="108" r="93" fill="none" stroke="var(--track)" strokeWidth="7"/><circle cx="108" cy="108" r="93" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - elapsed / 100)} transform="rotate(-90 108 108)" opacity={elapsed > 0 ? 1 : 0}/></svg>
        <div className="dial-copy"><span className={`timer-value${timer.running ? ' is-running' : ''}`} dir="ltr" role="timer" aria-label={t('focus.remaining', {clock})}>{clock}</span><span>{remaining === 0 ? t('focus.ended') : timer.running ? t('focus.running') : timer.state.id ? t('focus.paused') : t('focus.ready', {kind: kindLabel[kind]})}</span></div>
      </div>
      <div className="timer-actions"><button type="button" className="button primary" onClick={() => timer.running ? timer.pause() : timer.start(preset)}>{timer.running ? <Pause size={19}/> : <Play size={19}/>} {timer.running ? t('focus.pause') : timer.state.id ? t('focus.resume') : t('focus.start')}</button><button type="button" className="icon-button reset" aria-label={t('focus.reset')} onClick={() => timer.state.id ? setSwitchTo(kind) : timer.reset(kind, preset)}><RotateCcw size={20}/></button></div>
      <p className="muted focus-note">{t('focus.note')}</p>
    </div>
    {timer.alert && <div className="notice success" role="status"><BellRing size={19}/><span>{t(timer.alert)}</span>{finishedTask && <button type="button" className="text-button" disabled={finish.busy} onClick={() => void finish.run(() => mutation.complete(finishedTask.id), taskToggleText(true, locale))}><Link2 size={15}/>{finish.busy ? t('focus.saving') : t('focus.completeTask')}</button>}<button type="button" className="icon-button" onClick={timer.clearAlert} aria-label={t('common.hideNotice')}><X size={17}/></button></div>}
    <FormError error={finish.error}/>
    {timer.pendingCount > 0 && <div className="notice" role="status"><span>{timer.stuck ? t('focus.pendingStuck') : timer.saveError ? t('focus.pendingError') : t('focus.pendingSaving')}</span>{timer.stuck ? <><button type="button" className="text-button" onClick={timer.retry}>{t('common.retry')}</button><button type="button" className="text-button" onClick={() => setDiscarding(true)}>{t('common.discard')}</button></> : timer.saveError && <button type="button" className="text-button" onClick={timer.retry}>{t('common.retry')}</button>}</div>}
    <section className="content-stack">
      <SectionTitle title={t('focus.history')} action={ordered.length > 8 ? <button type="button" className="text-button" onClick={() => setAll(!all)}>{all ? t('focus.latestOnly') : t('focus.showAll')}</button> : undefined}/>
      {(ordered.length > 5 || searching) && <div className="session-search">
        <label className="sr-only" htmlFor="focus-search">{t('focus.searchSessions')}</label>
        <div className="input-icon">
          <Search size={17} aria-hidden="true"/>
          <input id="focus-search" type="search" value={query} placeholder={t('focus.searchSessions')} onChange={(event) => setQuery(event.target.value)}/>
        </div>
        {searching && <p className="muted">{t('focus.searchCount', {shown: numeral(matching.length, locale), total: numeral(ordered.length, locale)})}</p>}
      </div>}
      {matching.length ? <ul className="items">{(all ? matching : matching.slice(0, 8)).map((session) => <li key={session.id} data-session-id={session.id} className="session-row panel"><span className="mini-icon">{session.kind === 'focus' ? <TimerIcon size={20}/> : <Coffee size={20}/>}</span><div className="min-w-0 grow"><h3 dir="auto">{titleOf(session)}</h3><p className="muted">{numeral(session.minutes, locale)} {t('unit.minuteShort')} · {shortDay(session.date, locale)} · {formatClock(session.endedAt, locale)}</p></div><div className="row-actions"><button type="button" className="icon-button" aria-label={t('focus.editLabel')} onClick={() => setEdit(session)}><Pencil size={17}/></button><button type="button" className="icon-button destructive" aria-label={t('focus.deleteLabel')} onClick={() => setDeleting(session)}><Trash2 size={17}/></button></div></li>)}</ul> : <Empty art="focus" icon={History} title={searching ? t('focus.searchEmpty') : t('focus.historyEmpty')} text={searching ? t('focus.searchHint') : t('focus.historyEmptyText')}/>}
    </section>
    {config && <Settings settings={settings} save={mutation.settings} onClose={() => setConfig(false)}/>}
    {edit && <SessionEditor session={edit} save={mutation.edit} onClose={() => setEdit(null)}/>}
    {deleting && <ConfirmDelete name={titleOf(deleting)} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)}/>}
    {discarding && <Modal title={t('focus.discardTitle')} tone="danger" onClose={() => setDiscarding(false)}><div className="form-stack"><div className="notice" role="alert"><TriangleAlert size={19}/><span>{t('focus.discardBody')}</span></div><div className="form-actions"><button className="button danger" type="button" onClick={() => {timer.discard(); setDiscarding(false);}}>{t('focus.discardConfirm')}</button><button className="button secondary" type="button" onClick={() => setDiscarding(false)}>{t('common.cancel')}</button></div></div></Modal>}
    {switchTo && <Modal title={t('focus.switchTitle')} onClose={() => setSwitchTo(null)}><div className="form-stack"><p className="muted">{t('focus.switchBody')}</p><div className="form-actions"><button className="button danger" type="button" onClick={() => {timer.reset(switchTo, durationFor(switchTo, settings)); setSwitchTo(null);}}>{t('focus.switchConfirm')}</button><button className="button secondary" type="button" onClick={() => setSwitchTo(null)}>{t('focus.switchKeep')}</button></div></div></Modal>}
  </div>;
}

/** Pages are memoized: their props are stable, so a clock tick elsewhere skips them. */
export const Focus = memo(FocusView);

import {memo, useEffect, useMemo, useState, type CSSProperties} from 'react';
import {ArrowLeft, CalendarDays, Check, ClipboardList, Download, MoonStar, NotebookPen, Plus, RefreshCw, Sprout, Target, Timer} from 'lucide-react';
import {type Data, type Task} from './api';
import {habitToggleText} from './feedback';
import {useT} from './i18n/provider';
import {weekStats} from './stats';
import {fullDay, numeral, remainingToday, weekday} from './time';
import {orderTasks, TaskRow} from './Tasks';
import {CheckButton, CountUp, SectionTitle, useSubmit, FormError} from './ui';
import {WeeklyReview} from './WeeklyReview';
import {planForWeek, readPlan} from './plan';
import {readWeekStart, weekStartOf} from './weekStart';
import {readPins, sortPinned, taskPinKey} from './pins';
import {playOnce} from './motion';
import {daysSince, readSnooze, reminderDue, snoozeReminder} from './backupReminder';
import {type Note, type NoteInput} from './api';

function ReminderRow({lastExport, onExport, onSnooze}: {lastExport: number | null; onExport: () => void; onSnooze: () => void}) {
  const {t, locale} = useT();
  return <div className="panel reminder-row">
    <span className="mini-icon" aria-hidden="true"><Download size={19}/></span>
    <div className="reminder-copy">
      <strong>{t('reminder.title')}</strong>
      <p className="muted">{lastExport === null ? t('reminder.textNever') : t('reminder.text', {days: numeral(daysSince(lastExport), locale)})}</p>
    </div>
    <div className="reminder-actions">
      <button type="button" className="button secondary" onClick={onExport}>{t('reminder.action')}</button>
      <button type="button" className="text-button" onClick={onSnooze}>{t('common.later')}</button>
    </div>
  </div>;
}

function TodayHabit({name, done, onToggle}: {name: string; done: boolean; onToggle: () => Promise<unknown>}) {
  const {t, locale} = useT();
  const submit = useSubmit();
  const action = `${done ? t('dash.undoHabit') : t('dash.markHabit')} ${name}`;
  return <li className="mini-habit"><div className="flex items-center gap-3"><CheckButton done={done} busy={submit.busy} onClick={() => void submit.run(onToggle, habitToggleText(!done, locale))} label={action}/><span dir="auto">{name}</span></div><FormError error={submit.error}/></li>;
}

function DashboardView({date, data, toggle, track, onNewTask, onNewNote, onStartFocus, onEvening, saveNote, lastExport, onExport, pending, onSync}: {
  date: string;
  data: Data;
  toggle: (task: Task) => Promise<Task>;
  track: (id: number, done: boolean) => Promise<unknown>;
  onNewTask: () => void;
  onNewNote: () => void;
  onStartFocus: () => void;
  onEvening: () => void;
  saveNote: (input: NoteInput) => Promise<Note>;
  lastExport: number | null;
  onExport: () => void;
  pending: number;
  onSync: () => void;
}) {
  const {t, locale} = useT();
  const done = data.tasks.filter((task) => task.status === 'done' && task.completedDate === date).length;
  const taskPins = readPins(undefined, taskPinKey);
  const today = sortPinned(data.tasks.filter((task) => task.status === 'today' || (task.status === 'upcoming' && task.dueDate === date)).sort(orderTasks), taskPins, orderTasks);
  const [planTick, setPlanTick] = useState(0);
  const [snoozedUntil, setSnoozedUntil] = useState<number | null>(readSnooze);
  const hasData = data.tasks.length + data.notes.length + data.habits.length + data.sessions.length > 0;
  const remind = reminderDue({lastExport, hasData, snoozedUntil});
  const weekGoals = useMemo(() => planForWeek(readPlan(), date, readWeekStart()), [date, planTick]);
  const [left, setLeft] = useState(remainingToday);
  useEffect(() => {
    const tick = window.setInterval(() => setLeft(remainingToday()), 30_000);
    return () => window.clearInterval(tick);
  }, []);
  const animateBars = useMemo(() => playOnce('week-bars'), []);
  const leftHours = Math.floor(left / 3_600_000);
  const leftMinutes = Math.floor((left % 3_600_000) / 60_000);
  const total = done + today.length;
  const pct = total ? Math.round(100 * done / total) : 0;
  const celebrate = useMemo(() => total > 0 && today.length === 0 && playOnce('day-done'), [total, today.length]);
  const habits = data.habits.filter((habit) => habit.doneToday).length;
  const minutes = data.sessions.reduce((sum, session) => sum + (session.date === date && session.kind === 'focus' ? session.minutes : 0), 0);
  const week = weekStats(data.sessions, data.tasks, date, locale, weekStartOf(date, readWeekStart()));
  const busiest = Math.max(...week.days.map((day) => day.focusMinutes), 1);
  return <div className="content-stack dashboard">
    <div className="page-intro dashboard-intro"><p className="today-date"><CalendarDays size={17}/>{fullDay(date, locale)}<span className="day-left">{leftHours >= 1 ? t('day.left', {hours: numeral(leftHours, locale), minutes: numeral(leftMinutes, locale)}) : t('day.leftMinutes', {minutes: numeral(leftMinutes, locale)})}</span></p><h1>{t('dash.title')}</h1><p>{t('dash.text')}</p></div>
    <div className={`today-overview panel${celebrate ? ' is-complete' : ''}`} aria-label={t('dash.overview')}>
      <div className="overview-head"><span className="mini-icon"><Check size={21} strokeWidth={2.5}/></span><h2>{t('dash.progress')}</h2></div>
      <div className="overview-value"><strong><CountUp value={done} format={(n) => numeral(n, locale)}/></strong><span>{t('dash.ofTasks', {total: numeral(total, locale)})}</span></div>
      <div className="progress-track" role="meter" aria-label={t('dash.progressLabel')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={t('dash.progressText', {done: numeral(done, locale), total: numeral(total, locale)})}><div style={{width: `${pct}%`}}/></div>
      <p className="muted">{total ? t('dash.remaining', {count: numeral(today.length, locale)}) : t('dash.addFirst')}</p>
      <div className="overview-foot"><a href="#habits"><Sprout size={20}/><span>{t('nav.habits')}</span><b>{numeral(habits, locale)} / {numeral(data.habits.length, locale)}</b></a><a href="#focus"><Timer size={20}/><span>{t('nav.focus')}</span><b><CountUp value={minutes} format={(n) => numeral(n, locale)}/> {t('unit.minuteShort')}</b></a></div>
    </div>
    {pending > 0 && <div className="panel pending-row">
      <span className="mini-icon" aria-hidden="true"><RefreshCw size={18}/></span>
      <p className="muted">{t('dash.pendingSync', {count: numeral(pending, locale)})}</p>
      <button type="button" className="text-button" onClick={onSync}>{t('menu.syncNow')}</button>
    </div>}
    {remind && <ReminderRow lastExport={lastExport} onExport={onExport} onSnooze={() => setSnoozedUntil(snoozeReminder())}/>}
    <div className="quick-actions"><button type="button" className="button secondary" onClick={onNewTask}><Plus size={18}/>{t('quick.task')}</button><button type="button" className="button secondary" onClick={onNewNote}><NotebookPen size={18}/>{t('quick.note')}</button><button type="button" className="button secondary" onClick={onStartFocus}><Timer size={18}/>{t('quick.focus')}</button><button type="button" className="button secondary" onClick={onEvening}><MoonStar size={18}/>{t('evening.title')}</button></div>
    <section className="content-stack">
      <SectionTitle title={t('dash.week')} action={<a className="text-button" href="#stats">{t('stats.open')} <ArrowLeft size={16} className="arrow-forward"/></a>}/>
      <div className="panel week-panel">
        <div className="week-summary">
          <span className="week-stat"><b>{numeral(week.focusMinutes, locale)}</b> {t('unit.minute')}</span>
          <span className="week-stat"><b>{t('dash.sessions', {count: numeral(week.focusSessions, locale)})}</b></span>
          <span className="week-stat"><b>{t('dash.tasksDone', {count: numeral(week.tasksDone, locale)})}</b></span>
          <span className="week-stat"><b>{t('dash.perDay', {minutes: numeral(week.averageMinutes, locale)})}</b></span>
        </div>
        <ul className={`week-bars${animateBars ? ' is-animated' : ''}`} aria-label={t('dash.barsLabel', {days: numeral(week.days.length, locale)})}>
          {week.days.map((day, index) => <li key={day.date} className={`week-bar ${day.focusMinutes ? '' : 'is-empty'} ${day.date === date ? 'is-today' : ''} ${day.date > date ? 'is-future' : ''}`} style={{'--bar-index': index} as CSSProperties}>
            <b className="week-bar-value" aria-hidden="true">{day.date > date ? '' : numeral(day.focusMinutes, locale)}</b>
            <span className="week-bar-track" aria-hidden="true"><i style={{height: `${Math.round(100 * day.focusMinutes / busiest)}%`}}/></span>
            <small aria-hidden="true">{day.date === date ? t('common.today') : weekday(day.date, locale)}</small>
            <span className="visually-hidden">{t('dash.barLabel', {day: fullDay(day.date, locale), minutes: numeral(day.focusMinutes, locale)})}</span>
          </li>)}
        </ul>
        {week.tasks.length > 0 && <ul className="week-tasks">
          {week.tasks.slice(0, 3).map((task) => <li key={task.taskId ?? 'none'} className="week-task"><span className="min-w-0 grow truncate" dir="auto">{task.title}</span><b>{numeral(task.minutes, locale)} {t('unit.minuteShort')}</b></li>)}
          {week.unlinkedMinutes > 0 && <li className="week-task"><span className="min-w-0 grow">{t('dash.unlinked')}</span><b>{numeral(week.unlinkedMinutes, locale)} {t('unit.minuteShort')}</b></li>}
        </ul>}
        {week.bestDay ? <p className="muted">{t('dash.best', {day: fullDay(week.bestDay.date, locale), minutes: numeral(week.bestDay.focusMinutes, locale)})}</p> : <p className="muted">{t('dash.noWeek')}</p>}
      </div>
    </section>
    <WeeklyReview date={date} data={data} save={saveNote} onPlanSaved={() => setPlanTick((value) => value + 1)}/>
    {weekGoals.length > 0 && <section className="content-stack">
      <SectionTitle title={t('plan.thisWeek')} action={<a className="text-button" href="#home">{t('weekly.title')} <ArrowLeft size={16} className="arrow-forward"/></a>}/>
      <div className="panel plan-card">
        <span className="mini-icon"><Target size={19}/></span>
        <ol>{weekGoals.map((goal) => <li key={goal} dir="auto">{goal}</li>)}</ol>
      </div>
    </section>}
    <section className="content-stack">
      <SectionTitle title={t('dash.nextToday')} action={<a className="text-button" href="#tasks">{t('dash.allTasks')} <ArrowLeft size={16} className="arrow-forward"/></a>}/>
      {today.length ? <ul className="items">{today.slice(0, 4).map((task) => <TaskRow key={task.id} task={task} onToggle={() => toggle(task)}/>)}</ul> : <div className="panel quiet-row"><ClipboardList size={23}/><p>{t('dash.noTodayTasks')}</p><a href="#tasks" className="text-button">{t('dash.manageTasks')}</a></div>}
    </section>
    <section className="content-stack">
      <SectionTitle title={t('dash.todayHabits')} action={<a className="text-button" href="#habits">{t('dash.allHabits')} <ArrowLeft size={16} className="arrow-forward"/></a>}/>
      {data.habits.length ? <ul className="panel mini-habits">{data.habits.slice(0, 5).map((habit) => <TodayHabit key={habit.id} name={habit.name} done={habit.doneToday} onToggle={() => track(habit.id, !habit.doneToday)}/>)}</ul> : <div className="panel quiet-row"><Sprout size={23}/><p>{t('dash.firstHabit')}</p><a href="#habits" className="text-button">{t('dash.addHabit')}</a></div>}
    </section>
  </div>;
}

/** Pages are memoized: their props are stable, so a clock tick elsewhere skips them. */
export const Dashboard = memo(DashboardView);

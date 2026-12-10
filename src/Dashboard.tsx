import {ArrowLeft, CalendarDays, Check, ClipboardList, NotebookPen, Plus, Sprout, Timer} from 'lucide-react';
import {type Data, type Task} from './api';
import {habitToggleText} from './feedback';
import {weekStats} from './stats';
import {fullDay, numeral, weekday} from './time';
import {orderTasks, TaskRow} from './Tasks';
import {CheckButton, SectionTitle, useSubmit, FormError} from './ui';

function TodayHabit({name, done, onToggle}: {name: string; done: boolean; onToggle: () => Promise<unknown>}) {
  const submit = useSubmit();
  return <li className="mini-habit"><div className="flex items-center gap-3"><CheckButton done={done} busy={submit.busy} onClick={() => void submit.run(onToggle, habitToggleText(!done))} label={`${done ? 'إلغاء إنجاز' : 'تسجيل'} ${name}`}/><span dir="auto">{name}</span></div><FormError error={submit.error}/></li>;
}

export function Dashboard({date, data, toggle, track}: {date: string; data: Data; toggle: (task: Task) => Promise<Task>; track: (id: number, done: boolean) => Promise<unknown>}) {
  const done = data.tasks.filter((task) => task.status === 'done' && task.completedDate === date).length;
  const today = data.tasks.filter((task) => task.status === 'today' || (task.status === 'upcoming' && task.dueDate === date)).sort(orderTasks);
  const total = done + today.length;
  const pct = total ? Math.round(100 * done / total) : 0;
  const habits = data.habits.filter((habit) => habit.doneToday).length;
  const minutes = data.sessions.reduce((sum, session) => sum + (session.date === date && session.kind === 'focus' ? session.minutes : 0), 0);
  const week = weekStats(data.sessions, data.tasks, date);
  const busiest = Math.max(...week.days.map((day) => day.focusMinutes), 1);
  return <div className="content-stack dashboard">
    <div className="page-intro dashboard-intro"><p className="today-date"><CalendarDays size={17}/>{fullDay(date)}</p><h1>نظرة على يومك</h1><p>راجع ما أُنجز، واختر ما يستحق تركيزك الآن.</p></div>
    <div className="today-overview panel" aria-label="ملخّص اليوم">
      <div className="overview-head"><span className="mini-icon"><Check size={21} strokeWidth={2.5}/></span><h2>تقدّم المهام اليوم</h2></div>
      <div className="overview-value"><strong>{numeral(done)}</strong><span>من {numeral(total)} مهام</span></div>
      <div className="progress-track" role="meter" aria-label="نسبة إنجاز المهام اليوم" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${numeral(done)} من ${numeral(total)} مهام`}><div style={{width: `${pct}%`}}/></div>
      <p className="muted">{total ? `${numeral(today.length)} متبقية اليوم` : 'أضف أول مهمة لتتابع تقدّمك هنا.'}</p>
      <div className="overview-foot"><a href="#habits"><Sprout size={20}/><span>العادات</span><b>{numeral(habits)} / {numeral(data.habits.length)}</b></a><a href="#focus"><Timer size={20}/><span>التركيز</span><b>{numeral(minutes)} د</b></a></div>
    </div>
    <div className="quick-actions"><a className="button secondary" href="#tasks"><Plus size={18}/>مهام اليوم</a><a className="button secondary" href="#notes"><NotebookPen size={18}/>التقاط فكرة</a><a className="button secondary" href="#focus"><Timer size={18}/>جلسة تركيز</a></div>
    <section className="content-stack">
      <SectionTitle title="هذا الأسبوع" action={<a className="text-button" href="#focus">جلسة تركيز <ArrowLeft size={16}/></a>}/>
      <div className="panel week-panel">
        <div className="week-summary">
          <span className="week-stat"><b>{numeral(week.focusMinutes)}</b> دقيقة تركيز</span>
          <span className="week-stat"><b>{numeral(week.focusSessions)}</b> جلسة</span>
          <span className="week-stat"><b>{numeral(week.tasksDone)}</b> مهمة مكتملة</span>
          <span className="week-stat"><b>{numeral(week.averageMinutes)}</b> دقيقة/يوم</span>
        </div>
        <ul className="week-bars" aria-label={`دقائق التركيز في آخر ${numeral(week.days.length)} أيام`}>
          {week.days.map((day) => <li key={day.date} className={`week-bar ${day.focusMinutes ? '' : 'is-empty'} ${day.date === date ? 'is-today' : ''}`}>
            <i aria-hidden="true" style={{height: `${Math.round(100 * day.focusMinutes / busiest)}%`}}/>
            <small aria-hidden="true">{day.date === date ? 'اليوم' : weekday(day.date)}</small>
            <span className="visually-hidden">{fullDay(day.date)}: {numeral(day.focusMinutes)} دقيقة تركيز</span>
          </li>)}
        </ul>
        {week.tasks.length > 0 && <ul className="week-tasks">
          {week.tasks.slice(0, 3).map((task) => <li key={task.taskId ?? 'none'} className="week-task"><span className="min-w-0 grow truncate" dir="auto">{task.title}</span><b>{numeral(task.minutes)} د</b></li>)}
          {week.unlinkedMinutes > 0 && <li className="week-task"><span className="min-w-0 grow">بدون مهمة مرتبطة</span><b>{numeral(week.unlinkedMinutes)} د</b></li>}
        </ul>}
        {week.bestDay ? <p className="muted">أفضل يوم: {fullDay(week.bestDay.date)} · {numeral(week.bestDay.focusMinutes)} دقيقة</p> : <p className="muted">لا جلسات تركيز هذا الأسبوع بعد. ابدأ جلسة من صفحة التركيز.</p>}
      </div>
    </section>
    <section className="content-stack">
      <SectionTitle title="التالي اليوم" action={<a className="text-button" href="#tasks">كل المهام <ArrowLeft size={16}/></a>}/>
      {today.length ? <ul className="items">{today.slice(0, 4).map((task) => <TaskRow key={task.id} task={task} onToggle={() => toggle(task)}/>)}</ul> : <div className="panel quiet-row"><ClipboardList size={23}/><p>لا مهام متبقية اليوم.</p><a href="#tasks" className="text-button">إدارة المهام</a></div>}
    </section>
    <section className="content-stack">
      <SectionTitle title="عادات اليوم" action={<a className="text-button" href="#habits">كل العادات <ArrowLeft size={16}/></a>}/>
      {data.habits.length ? <ul className="panel mini-habits">{data.habits.slice(0, 5).map((habit) => <TodayHabit key={habit.id} name={habit.name} done={habit.doneToday} onToggle={() => track(habit.id, !habit.doneToday)}/>)}</ul> : <div className="panel quiet-row"><Sprout size={23}/><p>سجّل أول عادة تريد الالتزام بها.</p><a href="#habits" className="text-button">إضافة عادة</a></div>}
    </section>
  </div>;
}

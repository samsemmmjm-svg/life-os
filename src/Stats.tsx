import {useMemo, useState} from 'react';
import {Clock, Flame, Printer, Target, TrendingDown, TrendingUp} from 'lucide-react';
import {type Data} from './api';
import {useT} from './i18n/provider';
import {monthShort, numeral, shiftDay, shortDay, weekday} from './time';
import {SectionTitle} from './ui';
import {useNotices} from './notices';
import {
  bestHour, bestWeekday, delta, heatLevel, heatmap, notesByMonth, progress, projection,
  readGoals, topTags, totalsBetween, weekWindows, writeGoals, type Delta, type Goals,
} from './insights';

function DeltaBadge({value}: {value: Delta}) {
  const {t, locale} = useT();
  const direction = value.pct === null ? 'fresh' : value.change > 0 ? 'up' : value.change < 0 ? 'down' : 'same';
  const text = value.pct === null
    ? t('stats.fresh')
    : value.change === 0
      ? t('stats.same')
      : t(value.change > 0 ? 'stats.up' : 'stats.down', {pct: numeral(Math.abs(value.pct), locale)});
  return <span className={`delta ${direction}`}>
    {value.pct === null ? null : value.change > 0 ? <TrendingUp size={14}/> : value.change < 0 ? <TrendingDown size={14}/> : null}
    {text}
  </span>;
}

/** C1–C8: goals, week-over-week, best slot, heatmap, note insights and a printable report. */
export function Stats({date, data}: {date: string; data: Data}) {
  const {t, locale} = useT();
  const {notify} = useNotices();
  const [goals, setGoals] = useState<Goals>(readGoals);
  const [draft, setDraft] = useState<Goals>(goals);

  const windows = useMemo(() => weekWindows(date), [date]);
  const current = useMemo(() => totalsBetween(data.sessions, data.tasks, windows.current.start, windows.current.end), [data, windows]);
  const previous = useMemo(() => totalsBetween(data.sessions, data.tasks, windows.previous.start, windows.previous.end), [data, windows]);

  const minuteProgress = progress(current.minutes, goals.minutes);
  const taskProgress = progress(current.tasksDone, goals.tasks);
  const pace = projection(current.minutes, goals.minutes);
  const hour = bestHour(data.sessions);
  const day = bestWeekday(data.sessions);
  const heat = useMemo(() => heatmap(data.sessions, date, 84), [data.sessions, date]);
  const busiest = Math.max(1, ...heat.map((entry) => entry.minutes));
  const tags = topTags(data.notes, 6);
  const months = notesByMonth(data.notes, date, 6);
  const busiestMonth = Math.max(1, ...months.map((entry) => entry.count));
  const dayName = (index: number) => {
    const today = new Date(`${date}T12:00:00`).getDay();
    return weekday(shiftDay(date, index - today), locale);
  };
  const saveGoals = () => {
    setGoals(writeGoals(draft));
    notify('success', t('stats.goalsSaved'));
  };
  const tiles = [
    {key: 'minutes', label: t('stats.minutes'), value: current.minutes, unit: t('unit.minuteShort'), change: delta(current.minutes, previous.minutes)},
    {key: 'tasks', label: t('stats.tasks'), value: current.tasksDone, unit: '', change: delta(current.tasksDone, previous.tasksDone)},
    {key: 'sessions', label: t('stats.sessions'), value: current.sessions, unit: '', change: delta(current.sessions, previous.sessions)},
  ];

  return <div className="content-stack stats-page">
    <div className="page-intro flex items-start justify-between gap-3">
      <div><h1>{t('stats.title')}</h1><p>{t('stats.text')}</p></div>
      <button type="button" className="button secondary print-hide" onClick={() => window.print()}><Printer size={17}/>{t('stats.print')}</button>
    </div>

    <section className="content-stack">
      <SectionTitle title={t('stats.goals')} action={<span className="weekly-range">{shortDay(windows.current.start, locale)} – {shortDay(windows.current.end, locale)}</span>}/>
      <div className="panel goals-panel">
        <p className="muted" style={{margin: 0}}>{t('stats.goalsHint')}</p>
        <div className="form-grid">
          <label className="field"><span>{t('stats.goalMinutes')}</span><input type="number" min={0} max={100000} step={15} value={draft.minutes} onChange={(event) => setDraft({...draft, minutes: Number(event.target.value)})}/></label>
          <label className="field"><span>{t('stats.goalTasks')}</span><input type="number" min={0} max={1000} value={draft.tasks} onChange={(event) => setDraft({...draft, tasks: Number(event.target.value)})}/></label>
        </div>
        <div className="goal-actions print-hide"><button type="button" className="button primary" onClick={saveGoals}>{t('stats.saveGoals')}</button></div>
        {[{id: 'minutes', progress: minuteProgress, text: t('stats.goalMinutesProgress', {done: numeral(minuteProgress.value, locale), goal: numeral(minuteProgress.goal, locale)})},
          {id: 'tasks', progress: taskProgress, text: t('stats.goalTasksProgress', {done: numeral(taskProgress.value, locale), goal: numeral(taskProgress.goal, locale)})}].map((entry) => <div key={entry.id} className="goal-row">
          <div className="goal-head"><span>{entry.text}</span><b>{numeral(entry.progress.pct, locale)}%</b></div>
          <div className="progress-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={entry.progress.pct} aria-valuetext={entry.text}><div style={{width: `${entry.progress.pct}%`}}/></div>
        </div>)}
        <p className="muted goal-note">
          {pace.daysLeft === null ? t('stats.projectionNone') : pace.daysLeft === 0 ? t('stats.projectionDone') : t('stats.projection', {days: numeral(pace.daysLeft, locale)})}
        </p>
      </div>
    </section>

    <section className="content-stack">
      <SectionTitle title={t('stats.weekCompare')}/>
      <ul className="stats-tiles">
        {tiles.map((tile) => <li key={tile.key} className="panel stat-tile">
          <span className="muted">{tile.label}</span>
          <b>{numeral(tile.value, locale)}{tile.unit ? ` ${tile.unit}` : ''}</b>
          <DeltaBadge value={tile.change}/>
        </li>)}
      </ul>
    </section>

    <section className="content-stack">
      <SectionTitle title={t('stats.bestTime')}/>
      <ul className="stats-tiles two">
        <li className="panel stat-tile"><span className="muted"><Clock size={14}/> {t('stats.bestHour')}</span><b>{hour.hour === null ? '—' : t('stats.bestHourValue', {hour: numeral(hour.hour, locale)})}</b><span className="muted">{numeral(hour.minutes, locale)} {t('unit.minuteShort')}</span></li>
        <li className="panel stat-tile"><span className="muted"><Flame size={14}/> {t('stats.bestDay')}</span><b>{day.weekday === null ? '—' : dayName(day.weekday)}</b><span className="muted">{numeral(day.minutes, locale)} {t('unit.minuteShort')}</span></li>
      </ul>
      {hour.hour === null && <p className="muted">{t('stats.noneYet')}</p>}
    </section>

    <section className="content-stack">
      <SectionTitle title={t('stats.heatmap')} action={<span className="weekly-range">{t('stats.heatmapHint', {days: numeral(84, locale)})}</span>}/>
      <div className="panel heat-panel">
        <div className="heatmap" role="img" aria-label={t('stats.heatmapLabel')}>
          {heat.map((entry) => <span key={entry.date} className={`heat heat-${heatLevel(entry.minutes, busiest)}`} title={`${shortDay(entry.date, locale)} · ${numeral(entry.minutes, locale)} ${t('unit.minuteShort')}`}/>)}
        </div>
        <div className="heat-legend" aria-hidden="true"><span className="heat heat-0"/><span className="heat heat-1"/><span className="heat heat-2"/><span className="heat heat-3"/><span className="heat heat-4"/></div>
      </div>
    </section>

    <section className="content-stack">
      <SectionTitle title={t('stats.notes')}/>
      <div className="panel stats-notes">
        <div>
          <h3>{t('stats.topTags')}</h3>
          {tags.length ? <div className="tag-list">{tags.map((entry) => <span key={entry.tag} className="tag"><bdi>{entry.tag}</bdi><b>{numeral(entry.count, locale)}</b></span>)}</div> : <p className="muted">{t('stats.noTags')}</p>}
        </div>
        <div>
          <h3>{t('stats.perMonth')}</h3>
          <ul className="month-bars">
            {months.map((entry) => <li key={entry.month}>
              <b>{numeral(entry.count, locale)}</b>
              <span style={{height: `${Math.max(4, Math.round(100 * entry.count / busiestMonth))}%`}}/>
              <small>{monthShort(entry.month, locale)}</small>
            </li>)}
          </ul>
        </div>
      </div>
    </section>
  </div>;
}

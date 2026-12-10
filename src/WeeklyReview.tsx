import {useState} from 'react';
import {type Data, type Note, type NoteInput} from './api';
import {useT} from './i18n/provider';
import {numeral, shortDay} from './time';
import {useBeforeUnload, FormError, Label, SectionTitle, SubmitButton, useSubmit} from './ui';
import {clearDraft, readDraft, writeDraft} from './drafts';
import {reviewNote, weeklySummary} from './weeklyReview';
import {progress, readGoals, totalsBetween} from './insights';
import {cleanGoals, planForWeek, planGoalLimit, planGoals, planSection, readPlan, weekStart, writePlan} from './plan';
import {shiftDay} from './time';
import {useNotices} from './notices';
import {readWeekStart, weekStartOf} from './weekStart';

/**
 * Weekly review card: the week's numbers plus a note that is saved through the
 * normal notes endpoint, so the database schema stays untouched.
 */
export function WeeklyReview({date, data, save, onPlanSaved}: {date: string; data: Data; save: (input: NoteInput) => Promise<Note>; onPlanSaved?: () => void}) {
  const {t, locale} = useT();
  const {notify} = useNotices();
  const reviewKey = 'weekly.review';
  const [text, setText] = useState(() => readDraft(reviewKey)?.text ?? '');
  const weekStartDay = readWeekStart();
  const summary = weeklySummary(data, date, weekStartOf(date, weekStartDay));
  useBeforeUnload(Boolean(text.trim()));
  const [saved, setSaved] = useState(false);
  const submit = useSubmit(() => {
    setText('');
    clearDraft(reviewKey);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 900);
  });
  const nextWeek = weekStart(shiftDay(date, 7), weekStartDay);
  const [goals, setGoals] = useState<string[]>(() => {
    const saved = readPlan();
    const seeded = planForWeek(saved, shiftDay(date, 7), weekStartDay);
    return Array.from({length: planGoals}, (_, index) => seeded[index] ?? '');
  });
  const goalValue = (index: number) => goals[index] ?? '';
  const setGoal = (index: number, value: string) => setGoals((before) => before.map((goal, at) => at === index ? value : goal));
  const savePlan = () => {
    const cleaned = cleanGoals(goals);
    if (!cleaned.length) return;
    writePlan({week: nextWeek, goals: cleaned});
    notify('success', t('plan.saved'));
    onPlanSaved?.();
  };
  const planText = planSection(goals) ? `${t('plan.sectionLabel')}\n${planSection(goals)}` : '';
  const change = (value: string) => {
    setText(value);
    if (value.trim()) writeDraft(reviewKey, {text: value});
    else clearDraft(reviewKey);
  };
  const range = `${shortDay(summary.start, locale)} – ${shortDay(summary.end, locale)}`;
  const title = t('weekly.noteTitle', {start: shortDay(summary.start, locale), end: shortDay(summary.end, locale)});
  const summaryLine = t('weekly.summaryLine', {
    done: numeral(summary.tasksDone, locale),
    open: numeral(summary.tasksOpen, locale),
    habits: numeral(summary.habitsLogged, locale),
    minutes: numeral(summary.focusMinutes, locale),
    sessions: numeral(summary.focusSessions, locale),
  });
  const line = [summaryLine, planText].filter(Boolean).join('\n\n');
  const goalTargets = readGoals();
  const totals = totalsBetween(data.sessions, data.tasks, summary.start, summary.end);
  const minuteGoal = progress(totals.minutes, goalTargets.minutes);
  const taskGoal = progress(totals.tasksDone, goalTargets.tasks);
  const stats = [
    {key: 'done', value: summary.tasksDone, label: t('weekly.tasksDone')},
    {key: 'open', value: summary.tasksOpen, label: t('weekly.tasksOpen')},
    {key: 'habits', value: summary.habitsLogged, label: t('weekly.habits')},
    {key: 'focus', value: summary.focusMinutes, label: t('weekly.focus')},
  ];
  return <section className="content-stack">
    <SectionTitle title={t('weekly.title')} action={<span className="weekly-range">{range}</span>}/>
    <div className={`panel weekly-panel${saved ? ' is-saved' : ''}`}>
      <p className="weekly-text">{t('weekly.text')}</p>
      <ul className="weekly-stats">
        {stats.map(({key, value, label}) => <li key={key}><b>{numeral(value, locale)}</b><span>{label}</span></li>)}
      </ul>
      <p className="weekly-sessions muted">{t('weekly.sessions', {count: numeral(summary.focusSessions, locale)})}</p>
      <div className="weekly-goals">
        <div className="goal-head"><a className="text-button" href="#stats">{t('stats.goals')}</a><b>{numeral(minuteGoal.pct, locale)}%</b></div>
        <div className="progress-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={minuteGoal.pct} aria-valuetext={t('stats.goalMinutesProgress', {done: numeral(minuteGoal.value, locale), goal: numeral(minuteGoal.goal, locale)})}><div style={{width: `${minuteGoal.pct}%`}}/></div>
        <div className="goal-head"><span>{t('stats.goalTasksProgress', {done: numeral(taskGoal.value, locale), goal: numeral(taskGoal.goal, locale)})}</span><b>{numeral(taskGoal.pct, locale)}%</b></div>
        <div className="progress-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={taskGoal.pct} aria-valuetext={t('stats.goalTasksProgress', {done: numeral(taskGoal.value, locale), goal: numeral(taskGoal.goal, locale)})}><div style={{width: `${taskGoal.pct}%`}}/></div>
      </div>
      <div className="plan-block">
        <h3>{t('plan.title')}</h3>
        <p className="muted weekly-text">{t('plan.hint')}</p>
        <div className="form-stack">
          {Array.from({length: planGoals}, (_, index) => <Label key={index} id={`plan-goal-${index}`} text={t('plan.goal', {index: numeral(index + 1, locale)})}>
            <input id={`plan-goal-${index}`} dir="auto" maxLength={planGoalLimit} value={goalValue(index)} onChange={(event) => setGoal(index, event.target.value)}/>
          </Label>)}
        </div>
        <div className="form-actions"><button type="button" className="button secondary" onClick={savePlan} disabled={!cleanGoals(goals).length}>{t('plan.save')}</button></div>
      </div>
      <form className="form-stack" onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        void submit.run(() => save(reviewNote({title, text, summary: line})), t('weekly.saved'));
      }}>
        <Label id="weekly-note" text={t('weekly.field')} hint={t('weekly.fieldHint')}>
          <textarea id="weekly-note" name="review" dir="auto" rows={3} maxLength={2000} value={text} placeholder={t('weekly.placeholder')} onChange={(event) => change(event.target.value)}/>
        </Label>
        <FormError error={submit.error}/>
        <div className="form-actions">
          <SubmitButton busy={submit.busy} disabled={!text.trim()}>{t('weekly.save')}</SubmitButton>
        </div>
      </form>
    </div>
  </section>;
}

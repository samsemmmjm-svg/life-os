import {useState} from 'react';
import {type Data, type Note, type NoteInput} from './api';
import {useT} from './i18n/provider';
import {numeral, shortDay} from './time';
import {useBeforeUnload, FormError, Label, SectionTitle, SubmitButton, useSubmit} from './ui';
import {clearDraft, readDraft, writeDraft} from './drafts';
import {reviewNote, weeklySummary} from './weeklyReview';

/**
 * Weekly review card: the week's numbers plus a note that is saved through the
 * normal notes endpoint, so the database schema stays untouched.
 */
export function WeeklyReview({date, data, save}: {date: string; data: Data; save: (input: NoteInput) => Promise<Note>}) {
  const {t, locale} = useT();
  const reviewKey = 'weekly.review';
  const [text, setText] = useState(() => readDraft(reviewKey)?.text ?? '');
  const summary = weeklySummary(data, date);
  useBeforeUnload(Boolean(text.trim()));
  const submit = useSubmit(() => {setText(''); clearDraft(reviewKey);});
  const change = (value: string) => {
    setText(value);
    if (value.trim()) writeDraft(reviewKey, {text: value});
    else clearDraft(reviewKey);
  };
  const range = `${shortDay(summary.start, locale)} – ${shortDay(summary.end, locale)}`;
  const title = t('weekly.noteTitle', {start: shortDay(summary.start, locale), end: shortDay(summary.end, locale)});
  const line = t('weekly.summaryLine', {
    done: numeral(summary.tasksDone, locale),
    open: numeral(summary.tasksOpen, locale),
    habits: numeral(summary.habitsLogged, locale),
    minutes: numeral(summary.focusMinutes, locale),
    sessions: numeral(summary.focusSessions, locale),
  });
  const stats = [
    {key: 'done', value: summary.tasksDone, label: t('weekly.tasksDone')},
    {key: 'open', value: summary.tasksOpen, label: t('weekly.tasksOpen')},
    {key: 'habits', value: summary.habitsLogged, label: t('weekly.habits')},
    {key: 'focus', value: summary.focusMinutes, label: t('weekly.focus')},
  ];
  return <section className="content-stack">
    <SectionTitle title={t('weekly.title')} action={<span className="weekly-range">{range}</span>}/>
    <div className="panel weekly-panel">
      <p className="weekly-text">{t('weekly.text')}</p>
      <ul className="weekly-stats">
        {stats.map(({key, value, label}) => <li key={key}><b>{numeral(value, locale)}</b><span>{label}</span></li>)}
      </ul>
      <p className="weekly-sessions muted">{t('weekly.sessions', {count: numeral(summary.focusSessions, locale)})}</p>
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

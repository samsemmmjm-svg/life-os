import {memo, useState} from 'react';
import {Check, Flame, Pencil, Plus, Sprout, Trash2} from 'lucide-react';
import {type Habit, type HabitInput} from './api';
import {habitToggleText, savedText} from './feedback';
import {useT} from './i18n/provider';
import {numeral, shortDay, weekday} from './time';
import {isStreakMilestone} from './motion';
import {ConfirmDelete, Empty, form, FormError, Label, Modal, SubmitButton, useSubmit} from './ui';

type Mutation = {save: (input: HabitInput, id?: number) => Promise<Habit>; remove: (id: number) => Promise<unknown>; track: (habit: Habit, date: string, done: boolean) => Promise<Habit>};

function HabitEditor({habit, onClose, save}: {habit?: Habit; onClose: () => void; save: Mutation['save']}) {
  const {t, locale} = useT();
  const submit = useSubmit(onClose);
  return <Modal title={habit ? t('habits.editTitle') : t('habits.new')} onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {
      const values = form(event);
      void submit.run(() => save({name: String(values.get('name')).trim(), description: String(values.get('description')).trim()}, habit?.id), savedText('habit', habit ? 'updated' : 'created', locale));
    }}>
      <Label id="habit-name" text={t('habits.name')}><input name="name" id="habit-name" dir="auto" required maxLength={100} defaultValue={habit?.name} placeholder={t('habits.namePlaceholder')} autoFocus/></Label>
      <Label id="habit-description" text={t('habits.description')}><textarea id="habit-description" name="description" dir="auto" rows={3} maxLength={1000} defaultValue={habit?.description} placeholder={t('habits.descriptionPlaceholder')}/></Label>
      <FormError error={submit.error}/>
      <div className="form-actions"><SubmitButton busy={submit.busy}>{t('habits.save')}</SubmitButton><button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>{t('common.cancel')}</button></div>
    </form>
  </Modal>;
}

function HabitCard({habit, date, mutation, onEdit, onDelete}: {habit: Habit; date: string; mutation: Mutation; onEdit: () => void; onDelete: () => void}) {
  const {t, locale} = useT();
  const submit = useSubmit();
  // N6: one quiet celebration when a streak reaches a seventh day.
  const [milestone, setMilestone] = useState(false);
  const track = (day: Habit['days'][number]) => void submit.run(async () => {
    const next = await mutation.track(habit, day.date, !day.done);
    if (!day.done && isStreakMilestone(next.streak)) {
      setMilestone(true);
      window.setTimeout(() => setMilestone(false), 1300);
    }
    return next;
  }, habitToggleText(!day.done, locale));
  return <li className={`habit-card panel${milestone ? ' is-milestone' : ''}`} data-habit-id={habit.id}>
    <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 dir="auto">{habit.name}</h3>{habit.description && <p dir="auto" className="item-description">{habit.description}</p>}</div><div className="row-actions"><button type="button" className="icon-button" aria-label={t('habits.editAria', {name: habit.name})} onClick={onEdit}><Pencil size={17}/></button><button type="button" className="icon-button destructive" aria-label={t('habits.deleteAria', {name: habit.name})} onClick={onDelete}><Trash2 size={17}/></button></div></div>
    <p className="streak"><Flame size={16}/><strong>{numeral(habit.streak, locale)}</strong> {habit.streak === 1 ? t('habits.streakOne') : t('habits.streakMany')}</p>
    <div className="habit-days" aria-label={t('habits.lastSeven')}>
      {habit.days.map((day) => <div key={day.date} className="habit-day">
        <span className="day-caption">{day.date === date ? t('common.today') : weekday(day.date, locale)}</span>
        <button type="button" aria-label={t('habits.dayAria', {day: day.date === date ? t('common.today') : shortDay(day.date, locale), name: habit.name})} aria-pressed={day.done} data-date={day.date} disabled={submit.busy || day.date > date} className={`day-button ${day.done ? 'checked' : ''} ${day.date === date ? 'is-today' : ''}`} onClick={() => track(day)}>{day.done ? <Check size={18} strokeWidth={2.5}/> : <span/>}</button>
      </div>)}
    </div>
    <FormError error={submit.error}/>
  </li>;
}

function HabitsView({habits, date, mutation}: {habits: Habit[]; date: string; mutation: Mutation}) {
  const {t, locale} = useT();
  const [edit, setEdit] = useState<Habit | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Habit | null>(null);
  const done = habits.filter((habit) => habit.doneToday).length;
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3"><div><h1>{t('habits.title')}</h1><p>{t('habits.text')}</p></div><button className="button primary" type="button" onClick={() => setEdit('new')}><Plus size={18}/>{t('habits.new')}</button></div>
    {habits.length ? <><div className="panel habit-summary"><Sprout size={22}/><span>{t('habits.summary')}</span><strong>{t('habits.of', {done: numeral(done, locale), total: numeral(habits.length, locale)})}</strong></div><ul className="items">{habits.map((habit) => <HabitCard key={habit.id} habit={habit} date={date} mutation={mutation} onEdit={() => setEdit(habit)} onDelete={() => setDeleting(habit)}/>)}</ul></> : <Empty art="habits" icon={Sprout} title={t('habits.empty')} text={t('habits.emptyText')} action={<button className="button secondary" type="button" onClick={() => setEdit('new')}><Plus size={17}/>{t('habits.add')}</button>}/>}
    {edit && <HabitEditor habit={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} save={mutation.save}/>}
    {deleting && <ConfirmDelete name={deleting.name} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)}/>}
  </div>;
}

/** Pages are memoized: their props are stable, so a clock tick elsewhere skips them. */
export const Habits = memo(HabitsView);

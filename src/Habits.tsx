import {useState} from 'react';
import {Check, Flame, Pencil, Plus, Sprout, Trash2} from 'lucide-react';
import {type Habit, type HabitInput} from './api';
import {habitToggleText, savedText} from './feedback';
import {numeral, shortDay, weekday} from './time';
import {ConfirmDelete, Empty, form, FormError, Label, Modal, SubmitButton, useSubmit} from './ui';

type Mutation = {save: (input: HabitInput, id?: number) => Promise<Habit>; remove: (id: number) => Promise<unknown>; track: (habit: Habit, date: string, done: boolean) => Promise<Habit>};

function HabitEditor({habit, onClose, save}: {habit?: Habit; onClose: () => void; save: Mutation['save']}) {
  const submit = useSubmit(onClose);
  return <Modal title={habit ? 'تعديل العادة' : 'عادة جديدة'} onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {
      const values = form(event);
      void submit.run(() => save({name: String(values.get('name')).trim(), description: String(values.get('description')).trim()}, habit?.id), savedText('habit', habit ? 'updated' : 'created'));
    }}>
      <Label id="habit-name" text="اسم العادة"><input name="name" id="habit-name" dir="auto" required maxLength={100} defaultValue={habit?.name} placeholder="مثال: قراءة عشر صفحات" autoFocus/></Label>
      <Label id="habit-description" text="وصف (اختياري)"><textarea id="habit-description" name="description" dir="auto" rows={3} maxLength={1000} defaultValue={habit?.description} placeholder="متى أو أين تريد الالتزام بها؟"/></Label>
      <FormError error={submit.error}/>
      <div className="form-actions"><SubmitButton busy={submit.busy}>حفظ العادة</SubmitButton><button type="button" className="button secondary" disabled={submit.busy} onClick={onClose}>إلغاء</button></div>
    </form>
  </Modal>;
}

function HabitCard({habit, date, mutation, onEdit, onDelete}: {habit: Habit; date: string; mutation: Mutation; onEdit: () => void; onDelete: () => void}) {
  const submit = useSubmit();
  return <li className="habit-card panel" data-habit-id={habit.id}>
    <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 dir="auto">{habit.name}</h3>{habit.description && <p dir="auto" className="item-description">{habit.description}</p>}</div><div className="row-actions"><button type="button" className="icon-button" aria-label={`تعديل ${habit.name}`} onClick={onEdit}><Pencil size={17}/></button><button type="button" className="icon-button destructive" aria-label={`حذف ${habit.name}`} onClick={onDelete}><Trash2 size={17}/></button></div></div>
    <p className="streak"><Flame size={16}/><strong>{numeral(habit.streak)}</strong> {habit.streak === 1 ? 'يوم متتالٍ' : 'أيام متتالية'}</p>
    <div className="habit-days" aria-label="آخر سبعة أيام">
      {habit.days.map((day) => <div key={day.date} className="habit-day">
        <span className="day-caption">{day.date === date ? 'اليوم' : weekday(day.date)}</span>
        <button type="button" aria-label={`${day.date === date ? 'اليوم' : shortDay(day.date)} — ${habit.name}`} aria-pressed={day.done} data-date={day.date} disabled={submit.busy || day.date > date} className={`day-button ${day.done ? 'checked' : ''} ${day.date === date ? 'is-today' : ''}`} onClick={() => void submit.run(() => mutation.track(habit, day.date, !day.done), habitToggleText(!day.done))}>{day.done ? <Check size={18} strokeWidth={2.5}/> : <span/>}</button>
      </div>)}
    </div>
    <FormError error={submit.error}/>
  </li>;
}

export function Habits({habits, date, mutation}: {habits: Habit[]; date: string; mutation: Mutation}) {
  const [edit, setEdit] = useState<Habit | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Habit | null>(null);
  const done = habits.filter((habit) => habit.doneToday).length;
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3"><div><h1>العادات</h1><p>تابع التزامك يومًا بعد يوم.</p></div><button className="button primary" type="button" onClick={() => setEdit('new')}><Plus size={18}/>عادة جديدة</button></div>
    {habits.length ? <><div className="panel habit-summary"><Sprout size={22}/><span>عادات أُنجزت اليوم</span><strong>{numeral(done)} من {numeral(habits.length)}</strong></div><ul className="items">{habits.map((habit) => <HabitCard key={habit.id} habit={habit} date={date} mutation={mutation} onEdit={() => setEdit(habit)} onDelete={() => setDeleting(habit)}/>)}</ul></> : <Empty icon={Sprout} title="لا عادات بعد" text="أضف عادة بسيطة، ثم اضغط على اليوم لتسجيل إنجازك." action={<button className="button secondary" type="button" onClick={() => setEdit('new')}><Plus size={17}/>إضافة عادة</button>}/>}
    {edit && <HabitEditor habit={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} save={mutation.save}/>}
    {deleting && <ConfirmDelete name={deleting.name} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)} success={savedText('habit', 'deleted')}/>}
  </div>;
}

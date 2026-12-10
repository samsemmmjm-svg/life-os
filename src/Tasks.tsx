import {useState} from 'react';
import {CalendarDays, ClipboardList, Pencil, Plus, Trash2} from 'lucide-react';
import {priorities, statuses, type Priority, type Status, type Task, type TaskInput} from './api';
import {savedText, taskToggleText} from './feedback';
import {numeral, shortDay} from './time';
import {CheckButton, ConfirmDelete, Empty, form, FormError, Label, Modal, SubmitButton, useSubmit} from './ui';

const board: Status[] = ['today', 'upcoming', 'done'];
const ranking: Record<Priority, number> = {high: 0, medium: 1, low: 2};
export const orderTasks = (a: Task, b: Task) => ranking[a.priority] - ranking[b.priority] || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.id - a.id;

type Mutation = {save: (task: TaskInput, id?: number) => Promise<Task>; remove: (id: number) => Promise<unknown>; toggle: (task: Task) => Promise<Task>};

export function TaskRow({task, onEdit, onDelete, onToggle}: {task: Task; onEdit?: () => void; onDelete?: () => void; onToggle: () => Promise<unknown>}) {
  const submit = useSubmit();
  return <li className="task-row panel" data-task-id={task.id}>
    <div className="task-main flex items-start gap-3">
      <CheckButton done={task.status === 'done'} busy={submit.busy} label={task.status === 'done' ? `إعادة فتح ${task.title}` : `إكمال ${task.title}`} onClick={() => void submit.run(onToggle, taskToggleText(task.status !== 'done'))}/>
      <div className="min-w-0 grow">
        <h3 dir="auto" className={task.status === 'done' ? 'completed-title' : ''}>{task.title}</h3>
        {task.details && <p className="item-description" dir="auto">{task.details}</p>}
        <div className="meta-row"><span className={`priority ${task.priority}`}><span className="priority-dot"/>{priorities[task.priority]}</span>
          {task.dueDate && <span className="item-date"><CalendarDays size={14}/>{shortDay(task.dueDate)}</span>}</div>
      </div>
      {(onEdit || onDelete) && <div className="row-actions">
        {onEdit && <button className="icon-button" type="button" aria-label={`تعديل ${task.title}`} onClick={onEdit}><Pencil size={17}/></button>}
        {onDelete && <button className="icon-button destructive" type="button" aria-label={`حذف ${task.title}`} onClick={onDelete}><Trash2 size={17}/></button>}
      </div>}
    </div>
    <FormError error={submit.error}/>
  </li>;
}

function TaskEditor({task, initialStatus, onClose, save}: {task?: Task; initialStatus: Status; onClose: () => void; save: Mutation['save']}) {
  const submit = useSubmit(onClose);
  return <Modal title={task ? 'تعديل المهمة' : 'مهمة جديدة'} onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {
      const fields = form(event);
      void submit.run(() => save({title: String(fields.get('title')).trim(), details: String(fields.get('details')).trim(), status: fields.get('status') as Status, priority: fields.get('priority') as Priority, dueDate: String(fields.get('dueDate')) || null}, task?.id), savedText('task', task ? 'updated' : 'created'));
    }}>
      <Label id="task-title" text="عنوان المهمة"><input id="task-title" name="title" placeholder="مثال: مراجعة خطة الأسبوع" dir="auto" required maxLength={120} defaultValue={task?.title} autoFocus/></Label>
      <Label id="task-details" text="التفاصيل"><textarea id="task-details" name="details" placeholder="أضف الخطوة التالية إن أردت" dir="auto" rows={3} maxLength={2000} defaultValue={task?.details}/></Label>
      <div className="form-grid">
        <Label id="task-status" text="الحالة"><select id="task-status" name="status" defaultValue={task?.status ?? initialStatus}>{board.map((status) => <option key={status} value={status}>{statuses[status]}</option>)}</select></Label>
        <Label id="task-priority" text="الأولوية"><select id="task-priority" name="priority" defaultValue={task?.priority ?? 'medium'}>{(['low', 'medium', 'high'] as const).map((priority) => <option key={priority} value={priority}>{priorities[priority]}</option>)}</select></Label>
      </div>
      <Label id="task-due" text="تاريخ الاستحقاق (اختياري)"><input id="task-due" name="dueDate" type="date" defaultValue={task?.dueDate ?? ''}/></Label>
      <FormError error={submit.error}/>
      <div className="form-actions"><SubmitButton busy={submit.busy}>حفظ المهمة</SubmitButton><button type="button" onClick={onClose} className="button secondary" disabled={submit.busy}>إلغاء</button></div>
    </form>
  </Modal>;
}

export function Tasks({tasks, mutation}: {tasks: Task[]; mutation: Mutation}) {
  const [active, setActive] = useState<Status>('today');
  const [edit, setEdit] = useState<Task | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const shown = tasks.filter((task) => task.status === active).sort(orderTasks);
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3">
      <div><h1>المهام</h1><p>رتّب ما عليك، واعمل على الأهم أولًا.</p></div>
      <button type="button" className="button primary" onClick={() => setEdit('new')}><Plus size={18}/>مهمة جديدة</button>
    </div>
    <div className="segments" aria-label="حالة المهمة">
      {board.map((status) => <button key={status} type="button" aria-pressed={active === status} onClick={() => setActive(status)}>{statuses[status]} <span>{numeral(tasks.filter((task) => task.status === status).length)}</span></button>)}
    </div>
    {shown.length ? <ul className="items">{shown.map((task) => <TaskRow key={task.id} task={task} onEdit={() => setEdit(task)} onDelete={() => setDeleting(task)} onToggle={() => mutation.toggle(task)}/>)}</ul> : <Empty icon={ClipboardList} title={active === 'done' ? 'لا مهام مكتملة بعد' : 'لا مهام في هذه القائمة'} text={active === 'done' ? 'ستظهر المهام هنا عندما تضع علامة الإنجاز.' : 'أضف مهمة وحدّد أولويتها لتبدأ.'} action={active === 'done' ? undefined : <button type="button" className="button secondary" onClick={() => setEdit('new')}><Plus size={17}/>إضافة مهمة</button>}/>}
    {edit && <TaskEditor task={edit === 'new' ? undefined : edit} initialStatus={active === 'done' ? 'today' : active} save={async (input, id) => {const saved = await mutation.save(input, id); setActive(saved.status); return saved;}} onClose={() => setEdit(null)}/>}
    {deleting && <ConfirmDelete name={deleting.title} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)} success={savedText('task', 'deleted')}/>}
  </div>;
}

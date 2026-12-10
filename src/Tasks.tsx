import {useMemo, useState} from 'react';
import {CalendarDays, ClipboardList, Pencil, Plus, Search, Trash2, X} from 'lucide-react';
import {priorities, statuses, type Priority, type Status, type Task, type TaskInput} from './api';
import {savedText, taskToggleText} from './feedback';
import {useT} from './i18n/provider';
import {filterTasks, hasActiveFilters, quickFilterKeys, quickFilters, type QuickFilter} from './taskFilter';
import {numeral, shortDay} from './time';
import {CheckButton, ConfirmDelete, Empty, form, FormError, Label, Modal, SubmitButton, useSubmit} from './ui';

const board: Status[] = ['today', 'upcoming', 'done'];
const ranking: Record<Priority, number> = {high: 0, medium: 1, low: 2};
export const orderTasks = (a: Task, b: Task) => ranking[a.priority] - ranking[b.priority] || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.id - a.id;

type Mutation = {save: (task: TaskInput, id?: number) => Promise<Task>; remove: (id: number) => Promise<unknown>; toggle: (task: Task) => Promise<Task>};

export function TaskRow({task, onEdit, onDelete, onToggle}: {task: Task; onEdit?: () => void; onDelete?: () => void; onToggle: () => Promise<unknown>}) {
  const {t, locale} = useT();
  const submit = useSubmit();
  const priority = priorities(locale)[task.priority];
  return <li className="task-row panel" data-task-id={task.id}>
    <div className="task-main flex items-start gap-3">
      <CheckButton done={task.status === 'done'} busy={submit.busy} label={t(task.status === 'done' ? 'tasks.reopen' : 'tasks.complete', {title: task.title})} onClick={() => void submit.run(onToggle, taskToggleText(task.status !== 'done', locale))}/>
      <div className="min-w-0 grow">
        <h3 dir="auto" className={task.status === 'done' ? 'completed-title' : ''}>{task.title}</h3>
        {task.details && <p className="item-description" dir="auto">{task.details}</p>}
        <div className="meta-row"><span className={`priority ${task.priority}`}><span className="priority-dot"/>{priority}</span>
          {task.dueDate && <span className="item-date"><CalendarDays size={14}/>{shortDay(task.dueDate, locale)}</span>}</div>
      </div>
      {(onEdit || onDelete) && <div className="row-actions">
        {onEdit && <button className="icon-button" type="button" aria-label={t('tasks.editAria', {title: task.title})} onClick={onEdit}><Pencil size={17}/></button>}
        {onDelete && <button className="icon-button destructive" type="button" aria-label={t('tasks.deleteAria', {title: task.title})} onClick={onDelete}><Trash2 size={17}/></button>}
      </div>}
    </div>
    <FormError error={submit.error}/>
  </li>;
}

export function TaskEditor({task, initialStatus, onClose, save}: {task?: Task; initialStatus: Status; onClose: () => void; save: Mutation['save']}) {
  const {t, locale} = useT();
  const submit = useSubmit(onClose);
  const statusName = statuses(locale);
  const priorityName = priorities(locale);
  return <Modal title={task ? t('tasks.editTitle') : t('tasks.new')} onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {
      const fields = form(event);
      void submit.run(() => save({title: String(fields.get('title')).trim(), details: String(fields.get('details')).trim(), status: fields.get('status') as Status, priority: fields.get('priority') as Priority, dueDate: String(fields.get('dueDate')) || null}, task?.id), savedText('task', task ? 'updated' : 'created', locale));
    }}>
      <Label id="task-title" text={t('tasks.titleField')}><input id="task-title" name="title" placeholder={t('tasks.titlePlaceholder')} dir="auto" required maxLength={120} defaultValue={task?.title} autoFocus/></Label>
      <Label id="task-details" text={t('tasks.details')}><textarea id="task-details" name="details" placeholder={t('tasks.detailsPlaceholder')} dir="auto" rows={3} maxLength={2000} defaultValue={task?.details}/></Label>
      <div className="form-grid">
        <Label id="task-status" text={t('tasks.status')}><select id="task-status" name="status" defaultValue={task?.status ?? initialStatus}>{board.map((status) => <option key={status} value={status}>{statusName[status]}</option>)}</select></Label>
        <Label id="task-priority" text={t('tasks.priority')}><select id="task-priority" name="priority" defaultValue={task?.priority ?? 'medium'}>{(['low', 'medium', 'high'] as const).map((priority) => <option key={priority} value={priority}>{priorityName[priority]}</option>)}</select></Label>
      </div>
      <Label id="task-due" text={t('tasks.due')}><input id="task-due" name="dueDate" type="date" defaultValue={task?.dueDate ?? ''}/></Label>
      <FormError error={submit.error}/>
      <div className="form-actions"><SubmitButton busy={submit.busy}>{t('tasks.save')}</SubmitButton><button type="button" onClick={onClose} className="button secondary" disabled={submit.busy}>{t('common.cancel')}</button></div>
    </form>
  </Modal>;
}

export function Tasks({tasks, date, mutation}: {tasks: Task[]; date: string; mutation: Mutation}) {
  const {t, locale} = useT();
  const [active, setActive] = useState<Status>('today');
  const [query, setQuery] = useState('');
  const [quick, setQuick] = useState<QuickFilter>('all');
  const [edit, setEdit] = useState<Task | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const statusName = statuses(locale);
  const filtered = hasActiveFilters({query, quick});
  const shown = useMemo(
    () => filterTasks(tasks, {status: active, query, quick, today: date, locale}).sort(orderTasks),
    [tasks, active, query, quick, date, locale],
  );
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3">
      <div><h1>{t('tasks.title')}</h1><p>{t('tasks.text')}</p></div>
      <button type="button" className="button primary" onClick={() => setEdit('new')}><Plus size={18}/>{t('tasks.new')}</button>
    </div>
    <div className="segments" aria-label={t('tasks.boardLabel')}>
      {board.map((status) => <button key={status} type="button" aria-pressed={active === status} onClick={() => setActive(status)}>{statusName[status]} <span>{numeral(tasks.filter((task) => task.status === status).length, locale)}</span></button>)}
    </div>
    <div className="task-filters">
      <label className="sr-only" htmlFor="task-search">{t('tasks.searchLabel')}</label>
      <div className="input-icon search-input">
        <Search size={19}/>
        <input id="task-search" type="search" dir="auto" placeholder={t('tasks.searchPlaceholder')} value={query} maxLength={120} onChange={(event) => setQuery(event.target.value)}/>
        {query && <button type="button" className="icon-button" aria-label={t('tasks.clearSearch')} onClick={() => setQuery('')}><X size={18}/></button>}
      </div>
      <div className="chip-row" role="group" aria-label={t('tasks.filtersLabel')}>
        {quickFilters.map((filter) => <button key={filter} type="button" className="chip" data-filter={filter} aria-pressed={quick === filter} onClick={() => setQuick(filter)}>{t(quickFilterKeys[filter])}</button>)}
      </div>
    </div>
    {shown.length ? <ul className="items">{shown.map((task) => <TaskRow key={task.id} task={task} onEdit={() => setEdit(task)} onDelete={() => setDeleting(task)} onToggle={() => mutation.toggle(task)}/>)}</ul>
      : filtered
        ? <Empty icon={Search} title={t('tasks.noMatches')} text={t('tasks.noMatchesText')} action={<button type="button" className="button secondary" onClick={() => {setQuery(''); setQuick('all');}}>{t('tasks.clearFilters')}</button>}/>
        : <Empty icon={ClipboardList} title={active === 'done' ? t('tasks.emptyDone') : t('tasks.empty')} text={active === 'done' ? t('tasks.emptyDoneText') : t('tasks.emptyText')} action={active === 'done' ? undefined : <button type="button" className="button secondary" onClick={() => setEdit('new')}><Plus size={17}/>{t('tasks.add')}</button>}/>}
    {edit && <TaskEditor task={edit === 'new' ? undefined : edit} initialStatus={active === 'done' ? 'today' : active} save={async (input, id) => {const saved = await mutation.save(input, id); setActive(saved.status); return saved;}} onClose={() => setEdit(null)}/>}
    {deleting && <ConfirmDelete name={deleting.title} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)} success={savedText('task', 'deleted', locale)}/>}
  </div>;
}

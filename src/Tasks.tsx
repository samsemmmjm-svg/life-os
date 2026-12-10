import {memo, useEffect, useMemo, useRef, useState} from 'react';
import {Bookmark, CalendarDays, ClipboardList, NotebookPen, Pencil, Plus, Repeat, Search, Trash2, X} from 'lucide-react';
import {priorities, recurrenceLabels, recurrences, statuses, type Priority, type Recurrence, type Status, type Task, type TaskInput} from './api';
import {savedText, taskToggleText} from './feedback';
import {useT} from './i18n/provider';
import {filterTasks, hasActiveFilters, quickFilterKeys, quickFilters, type QuickFilter} from './taskFilter';
import {pressGuard} from './pressGuard';
import {readPins, sortPinned, togglePin as flipPin, writePins, taskPinKey} from './pins';
import {readLinks, notesForTask} from './links';
import {numeral, shortDay} from './time';
import {CheckButton, ConfirmDelete, Empty, form, FormError, Label, Modal, SubmitButton, useFormDraft, useSubmit} from './ui';

const board: Status[] = ['today', 'upcoming', 'done'];
const ranking: Record<Priority, number> = {high: 0, medium: 1, low: 2};
export const orderTasks = (a: Task, b: Task) => ranking[a.priority] - ranking[b.priority] || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.id - a.id;

type Mutation = {save: (task: TaskInput, id?: number) => Promise<Task>; remove: (id: number) => Promise<unknown>; toggle: (task: Task) => Promise<Task>};

export function TaskRow({task, onEdit, onDelete, onToggle, pinned, onPin, noteCount}: {task: Task; onEdit?: () => void; onDelete?: () => void; onToggle: () => Promise<unknown>; pinned?: boolean; onPin?: () => void; noteCount?: number}) {
  const {t, locale} = useT();
  const submit = useSubmit();
  const priority = priorities(locale)[task.priority];
  const pending = task.id < 0;
  const [closing, setClosing] = useState(false);
  // A tap holds this until its request settles: two taps can never send two
  // updates, and the button is free again the moment the answer arrives.
  const press = useRef(pressGuard());
  useEffect(() => {if (submit.error) setClosing(false); press.current.release();}, [submit.error]);
  const pinLabel = t(pinned ? 'tasks.unpinAria' : 'tasks.pinAria', {title: task.title});
  const toggle = () => {
    if (!press.current.hold()) return;
    const release = () => press.current.release();
    if (task.status === 'done' || pending) {void submit.run(onToggle, taskToggleText(task.status !== 'done', locale)).finally(release); return;}
    // Let the row finish its exit before the tab change removes it. The guard
    // stays held across that gap, so a double tap cannot slip a second request in.
    setClosing(true);
    window.setTimeout(() => {void submit.run(onToggle, taskToggleText(true, locale)).finally(release);}, 190);
  };
  return <li className={`task-row panel${pending ? ' is-pending' : ''}${closing ? ' is-closing' : ''}`} data-task-id={task.id}>
    <div className="task-main flex items-start gap-3">
      <CheckButton done={task.status === 'done'} busy={submit.busy} disabled={pending || closing} label={t(task.status === 'done' ? 'tasks.reopen' : 'tasks.complete', {title: task.title})} onClick={toggle}/>
      <div className="min-w-0 grow">
        <h3 dir="auto" className={task.status === 'done' ? 'completed-title' : ''}>{task.title}{pinned && <span className="pin-badge">{t('tasks.pinnedLabel')}</span>}{pending && <span className="pending-badge">{t('offline.pendingBadge')}</span>}</h3>
        {task.details && <p className="item-description" dir="auto">{task.details}</p>}
        <div className="meta-row"><span className={`priority ${task.priority}`}><span className="priority-dot"/>{priority}</span>
          {task.dueDate && <span className="item-date"><CalendarDays size={14}/>{shortDay(task.dueDate, locale)}</span>}
          {task.recurrence !== 'none' && <span className="item-date" title={t('tasks.repeatBadge', {label: recurrenceLabels(locale)[task.recurrence]})}><Repeat size={14}/>{recurrenceLabels(locale)[task.recurrence]}</span>}
          {noteCount ? <span className="item-date" title={t('tasks.notesCount', {count: numeral(noteCount, locale)})}><NotebookPen size={14}/>{numeral(noteCount, locale)}</span> : null}</div>
      </div>
      {(onEdit || onDelete || onPin) && !pending && <div className="row-actions">
        {onPin && <button className={`icon-button pin-button${pinned ? ' is-on' : ''}`} type="button" aria-pressed={Boolean(pinned)} aria-label={pinLabel} title={pinLabel} onClick={onPin}><Bookmark size={17} fill={pinned ? 'currentColor' : 'none'}/></button>}
        {onEdit && <button className="icon-button" type="button" aria-label={t('tasks.editAria', {title: task.title})} onClick={onEdit}><Pencil size={17}/></button>}
        {onDelete && <button className="icon-button destructive" type="button" aria-label={t('tasks.deleteAria', {title: task.title})} onClick={onDelete}><Trash2 size={17}/></button>}
      </div>}
    </div>
    <FormError error={submit.error}/>
  </li>;
}

export function TaskEditor({task, initialStatus, initialTitle, onClose, save}: {task?: Task; initialStatus: Status; initialTitle?: string; onClose: () => void; save: Mutation['save']}) {
  const {t, locale} = useT();
  const draft = useFormDraft('task.new', !task);
  const submit = useSubmit(() => {if (!task) draft.clear(); onClose();});
  const formRef = useRef<HTMLFormElement>(null);
  const statusName = statuses(locale);
  const priorityName = priorities(locale);
  const repeatName = recurrenceLabels(locale);
  const seed = draft.restored;
  const statusSeed = board.includes(seed.status as Status) ? (seed.status as Status) : undefined;
  const prioritySeed = (['low', 'medium', 'high'] as const).find((value) => value === seed.priority);
  const repeatSeed = recurrences.find((value) => value === seed.recurrence);
  return <Modal title={task ? t('tasks.editTitle') : t('tasks.new')} onClose={() => {if (!submit.busy) onClose();}}>
    <form key={draft.version} ref={formRef} className="form-stack" onInput={(event) => {if (!task) draft.capture(event.currentTarget);}} onSubmit={(event) => {
      const fields = form(event);
      void submit.run(() => save({title: String(fields.get('title')).trim(), details: String(fields.get('details')).trim(), status: fields.get('status') as Status, priority: fields.get('priority') as Priority, dueDate: String(fields.get('dueDate')) || null, recurrence: fields.get('recurrence') as Recurrence}, task?.id), savedText('task', task ? 'updated' : 'created', locale));
    }}>
      {draft.hasRestored && <p className="draft-hint muted">{t('draft.restored')} <button type="button" className="text-button" onClick={() => draft.clear()}>{t('draft.discard')}</button></p>}
      <Label id="task-title" text={t('tasks.titleField')}><input id="task-title" name="title" placeholder={t('tasks.titlePlaceholder')} dir="auto" required maxLength={120} defaultValue={task?.title ?? initialTitle ?? seed.title} autoFocus/></Label>
      <Label id="task-details" text={t('tasks.details')}><textarea id="task-details" name="details" placeholder={t('tasks.detailsPlaceholder')} dir="auto" rows={3} maxLength={2000} defaultValue={task?.details ?? seed.details}/></Label>
      <div className="form-grid">
        <Label id="task-status" text={t('tasks.status')}><select id="task-status" name="status" defaultValue={task?.status ?? statusSeed ?? initialStatus}>{board.map((status) => <option key={status} value={status}>{statusName[status]}</option>)}</select></Label>
        <Label id="task-priority" text={t('tasks.priority')}><select id="task-priority" name="priority" defaultValue={task?.priority ?? prioritySeed ?? 'medium'}>{(['low', 'medium', 'high'] as const).map((priority) => <option key={priority} value={priority}>{priorityName[priority]}</option>)}</select></Label>
      </div>
      <Label id="task-due" text={t('tasks.due')}><input id="task-due" name="dueDate" type="date" defaultValue={task?.dueDate ?? seed.dueDate ?? ''}/></Label>
      <Label id="task-repeat" text={t('tasks.repeat')} hint={t('tasks.repeatHint')}><select id="task-repeat" name="recurrence" defaultValue={task?.recurrence ?? repeatSeed ?? 'none'}>{recurrences.map((value) => <option key={value} value={value}>{repeatName[value]}</option>)}</select></Label>
      <FormError error={submit.error}/>
      <div className="form-actions"><SubmitButton busy={submit.busy}>{t('tasks.save')}</SubmitButton><button type="button" onClick={onClose} className="button secondary" disabled={submit.busy}>{t('common.cancel')}</button></div>
    </form>
  </Modal>;
}

function TasksView({tasks, date, mutation, seed}: {tasks: Task[]; date: string; mutation: Mutation; seed?: {text: string; at: number}}) {
  const {t, locale} = useT();
  const [pins, setPins] = useState<number[]>(() => readPins(undefined, taskPinKey));
  const linkCounts = useMemo(() => {
    const links = readLinks();
    const counts = new Map<number, number>();
    for (const id of new Set(Object.values(links))) counts.set(id, notesForTask(links, id));
    return counts;
  }, []);
  const [active, setActive] = useState<Status>('today');
  const [query, setQuery] = useState(seed?.text ?? '');
  const [quick, setQuick] = useState<QuickFilter>('all');
  const [edit, setEdit] = useState<Task | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const statusName = statuses(locale);
  const filtered = hasActiveFilters({query, quick});
  useEffect(() => {
    if (seed?.at) setQuery(seed.text);
  }, [seed?.at, seed?.text]);
  const shown = useMemo(
    () => sortPinned(filterTasks(tasks, {status: active, query, quick, today: date, locale}).sort(orderTasks), pins, orderTasks),
    [tasks, active, query, quick, date, locale, pins],
  );
  const pin = (id: number) => setPins((before) => writePins(flipPin(before, id), undefined, taskPinKey));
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
    {shown.length ? <ul className="items">{shown.map((task) => <TaskRow key={task.id} task={task} pinned={pins.includes(task.id)} onPin={() => pin(task.id)} noteCount={linkCounts.get(task.id)} onEdit={() => setEdit(task)} onDelete={() => setDeleting(task)} onToggle={() => mutation.toggle(task)}/>)}</ul>
      : filtered
        ? <Empty art="search" icon={Search} title={t('tasks.noMatches')} text={t('tasks.noMatchesText')} action={<button type="button" className="button secondary" onClick={() => {setQuery(''); setQuick('all');}}>{t('tasks.clearFilters')}</button>}/>
        : <Empty art="tasks" icon={ClipboardList} title={active === 'done' ? t('tasks.emptyDone') : t('tasks.empty')} text={active === 'done' ? t('tasks.emptyDoneText') : t('tasks.emptyText')} action={active === 'done' ? undefined : <button type="button" className="button secondary" onClick={() => setEdit('new')}><Plus size={17}/>{t('tasks.add')}</button>}/>}
    {edit && <TaskEditor task={edit === 'new' ? undefined : edit} initialStatus={active === 'done' ? 'today' : active} save={async (input, id) => {const saved = await mutation.save(input, id); setActive(saved.status); return saved;}} onClose={() => setEdit(null)}/>}
    {deleting && <ConfirmDelete name={deleting.title} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)}/>}
  </div>;
}

/** Pages are memoized: their props are stable, so a clock tick elsewhere skips them. */
export const Tasks = memo(TasksView);

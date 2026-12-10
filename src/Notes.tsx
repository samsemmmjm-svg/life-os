import {memo, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Bookmark, Hash, Link2, LayoutGrid, NotebookPen, Pencil, Plus, Rows3, Search, Trash2, X} from 'lucide-react';
import {type Note, type NoteInput, type Task} from './api';
import {savedText} from './feedback';
import {useT} from './i18n/provider';
import {dayKey, shortDay} from './time';
import {isPinned, prunePins, readPins, togglePin as flipPin, writePins} from './pins';
import {sortNotes, noteSorts, readNoteSort, readNoteView, writeNoteSort, writeNoteView, type NoteSort, type NotesView} from './notesView';
import {linkFor, pruneLinks, readLinks, setNoteLink, writeLinks, type NoteLinks} from './links';
import {prefersReducedMotion} from './motion';
import {ConfirmDelete, Empty, form, FormError, Label, Modal, SubmitButton, useFormDraft, useSubmit} from './ui';

export type NoteMutation = {save: (input: NoteInput, id?: number) => Promise<Note>; remove: (id: number) => Promise<unknown>};
const tagsFrom = (text: string) => [...new Set(text.split(/[،,;\n]/).map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean))];

export function NoteEditor({note, initialTitle, initialBody, onClose, save, tasks = [], link = null, onLinkChange, tagOptions = []}: {
  note?: Note;
  initialTitle?: string;
  initialBody?: string;
  onClose: () => void;
  save: NoteMutation['save'];
  tasks?: Task[];
  link?: number | null;
  onLinkChange?: (taskId: number | null) => void;
  tagOptions?: string[];
}) {
  const {t, locale} = useT();
  const draft = useFormDraft('note.new', !note);
  const formRef = useRef<HTMLFormElement>(null);
  const submit = useSubmit(() => {if (!note) draft.clear(); onClose();});
  const seed = draft.restored;
  return <Modal title={note ? t('notes.editTitle') : t('notes.newTitle')} onClose={() => {if (!submit.busy) onClose();}}>
    <form key={draft.version} ref={formRef} className="form-stack" onInput={(event) => {if (!note) draft.capture(event.currentTarget);}} onSubmit={(event) => {
      const fields = form(event);
      void submit.run(() => save({title: String(fields.get('title')).trim(), body: String(fields.get('body')).trim(), tags: tagsFrom(String(fields.get('tags')))}, note?.id), savedText('note', note ? 'updated' : 'created', locale));
    }}>
      {draft.hasRestored && <p className="draft-hint muted">{t('draft.restored')} <button type="button" className="text-button" onClick={() => draft.clear()}>{t('draft.discard')}</button></p>}
      <Label id="note-title" text={t('notes.titleField')}><input id="note-title" name="title" dir="auto" maxLength={120} defaultValue={note?.title ?? initialTitle ?? seed.title} placeholder={t('notes.titlePlaceholder')} autoFocus/></Label>
      <Label id="note-body" text={t('notes.body')}><textarea id="note-body" name="body" dir="auto" className="note-textarea" defaultValue={note?.body ?? initialBody ?? seed.body} rows={7} maxLength={12000} placeholder={t('notes.bodyPlaceholder')}/></Label>
      <Label id="note-tags" text={t('notes.tags')} hint={t('notes.tagsHint')}><input id="note-tags" name="tags" dir="auto" list="note-tag-options" placeholder={t('notes.tagsPlaceholder')} maxLength={250} defaultValue={note?.tags.join(t('common.listSeparator')) ?? seed.tags}/>{tagOptions.length > 0 && <datalist id="note-tag-options">{tagOptions.map((tag) => <option key={tag} value={tag}/>)}</datalist>}</Label>
      {note && onLinkChange && <Label id="note-link" text={t('notes.linkLabel')}><select id="note-link" value={link ?? ''} onChange={(event) => onLinkChange(event.target.value ? Number(event.target.value) : null)}><option value="">{t('notes.linkNone')}</option>{tasks.filter((task) => task.id > 0).map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></Label>}
      <FormError error={submit.error}/>
      <div className="form-actions"><SubmitButton busy={submit.busy}>{t('notes.save')}</SubmitButton><button type="button" onClick={onClose} className="button secondary" disabled={submit.busy}>{t('common.cancel')}</button></div>
    </form>
  </Modal>;
}

export function QuickCapture({save}: {save: NoteMutation['save']}) {
  const {t} = useT();
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const submit = useSubmit(() => {setBody(''); setTags('');});
  return <form className="panel capture form-stack" onSubmit={(event) => {event.preventDefault(); if (body.trim()) void submit.run(() => save({title: '', body: body.trim(), tags: tagsFrom(tags)}), t('notes.captured'));}}>
    <div className="capture-heading"><NotebookPen size={21}/><h2>{t('notes.capture')}</h2></div>
    <label className="sr-only" htmlFor="capture-body">{t('notes.captureIdea')}</label>
    <textarea id="capture-body" dir="auto" placeholder={t('notes.capturePlaceholder')} rows={3} maxLength={12000} value={body} onChange={(event) => setBody(event.target.value)}/>
    <div className="capture-row">
      <label className="sr-only" htmlFor="capture-tags">{t('notes.captureTags')}</label>
      <div className="input-icon min-w-0"><Hash size={16}/><input id="capture-tags" dir="auto" placeholder={t('notes.tagsOptional')} value={tags} maxLength={250} onChange={(event) => setTags(event.target.value)}/></div>
      <SubmitButton busy={submit.busy} disabled={!body.trim()}>{t('notes.saveIdea')}</SubmitButton>
    </div>
    <FormError error={submit.error}/>
  </form>;
}

function NotesView({notes, mutation, tasks = [], seed}: {notes: Note[]; mutation: NoteMutation; tasks?: Task[]; seed?: {text: string; at: number}}) {
  const {t, locale} = useT();
  const [query, setQuery] = useState(seed?.text ?? '');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<NoteSort>(readNoteSort);
  const [view, setView] = useState<NotesView>(readNoteView);
  const [links, setLinks] = useState<NoteLinks>(readLinks);
  const [edit, setEdit] = useState<Note | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Note | null>(null);
  const [pins, setPins] = useState<number[]>(readPins);
  const normalize = (value: string) => value.trim().normalize('NFKC').toLocaleLowerCase(locale).replace(/[ً-ٰـ]/g, '');
  const search = normalize(query);
  const knownTags = [...new Set(notes.flatMap((note) => note.tags))].sort((a, b) => a.localeCompare(b, locale));
  const chosen = knownTags.includes(tag) ? tag : '';
  const livePins = prunePins(pins, notes);
  const liveLinks = pruneLinks(links, notes, tasks);
  const matches = notes.filter((note) => (!chosen || note.tags.includes(chosen)) && (!search || normalize(`${note.title} ${note.body} ${note.tags.join(' ')}`).includes(search)));
  const shown = sortNotes(matches, livePins, sort, locale);
  const listRef = useRef<HTMLUListElement>(null);
  const rects = useRef(new Map<number, number>());
  // E9: when a pin or the sort mode moves a card, it glides instead of jumping.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const nodes = Array.from(list.querySelectorAll<HTMLElement>('[data-note-id]'));
    const reduced = prefersReducedMotion();
    for (const node of nodes) {
      const id = Number(node.dataset.noteId);
      const before = rects.current.get(id);
      if (before === undefined || reduced) continue;
      const dy = before - node.getBoundingClientRect().top;
      if (Math.abs(dy) > 2) node.animate([{transform: `translateY(${dy}px)`}, {transform: 'none'}], {duration: 220, easing: 'ease-out'});
    }
    rects.current = new Map(nodes.map((node) => [Number(node.dataset.noteId), node.getBoundingClientRect().top]));
  }, [pins, sort, view, query, tag, shown.length]);

  const pin = (id: number) => setPins((before) => writePins(flipPin(prunePins(before, notes), id)));
  const linkNote = (noteId: number, taskId: number | null) => setLinks((before) => writeLinks(setNoteLink(pruneLinks(before, notes, tasks), noteId, taskId)));
  useEffect(() => {
    if (seed?.at) setQuery(seed.text);
  }, [seed?.at, seed?.text]);
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3"><div><h1>{t('notes.title')}</h1><p>{t('notes.text')}</p></div><button className="button primary" type="button" onClick={() => setEdit('new')}><Plus size={18}/>{t('notes.new')}</button></div>
    <QuickCapture save={mutation.save}/>
    <div className="search-area">
      <label className="sr-only" htmlFor="search-notes">{t('notes.searchLabel')}</label>
      <div className="input-icon search-input"><Search size={20}/><input id="search-notes" type="search" dir="auto" placeholder={t('notes.searchPlaceholder')} value={query} onChange={(event) => setQuery(event.target.value)}/>{query && <button type="button" className="icon-button" aria-label={t('notes.clearSearch')} onClick={() => setQuery('')}><X size={18}/></button>}</div>
      {knownTags.length > 0 && <div className="tag-list"><button type="button" className="tag" aria-pressed={!chosen} onClick={() => setTag('')}>{t('notes.allTags')}</button>{knownTags.map((name) => <button type="button" className="tag" aria-pressed={chosen === name} key={name} onClick={() => setTag(chosen === name ? '' : name)}><Hash size={13}/><bdi>{name}</bdi></button>)}</div>}
    </div>
    <div className="notes-toolbar">
      <label className="sr-only" htmlFor="notes-sort">{t('notes.sortLabel')}</label>
      <select id="notes-sort" value={sort} onChange={(event) => setSort(writeNoteSort(event.target.value as NoteSort))}>
        {noteSorts.map((mode) => <option key={mode} value={mode}>{t(mode === 'updated' ? 'notes.sortUpdated' : mode === 'oldest' ? 'notes.sortOldest' : 'notes.sortTitle')}</option>)}
      </select>
      <button type="button" className="button secondary" aria-pressed={view === 'compact'} onClick={() => setView(writeNoteView(view === 'compact' ? 'cards' : 'compact'))}>
        {view === 'compact' ? <LayoutGrid size={16}/> : <Rows3 size={16}/>}
        {view === 'compact' ? t('notes.viewCards') : t('notes.viewCompact')}
      </button>
    </div>
    {shown.length ? <ul ref={listRef} className={`items note-grid${view === 'compact' ? ' is-compact' : ''}`}>{shown.map((note) => {
      const pending = note.id < 0;
      const pinned = !pending && isPinned(livePins, note.id);
      const label = note.title || t('notes.untitled');
      const pinLabel = t(pinned ? 'notes.unpinAria' : 'notes.pinAria', {title: label});
      const linkedTask = linkFor(liveLinks, note.id);
      const linkedTitle = linkedTask === null ? '' : tasks.find((task) => task.id === linkedTask)?.title ?? '';
      return <li key={note.id} className={`note-card panel${pinned ? ' is-pinned' : ''}${pending ? ' is-pending' : ''}`} data-note-id={note.id}>
      <div className="flex items-start justify-between gap-2"><h3 dir="auto" className="min-w-0">{label}{pending && <span className="pending-badge">{t('offline.pendingBadge')}</span>}</h3>{pending ? null : <div className="row-actions"><button type="button" className={`icon-button pin-button${pinned ? ' is-on' : ''}`} aria-pressed={pinned} aria-label={pinLabel} title={pinLabel} onClick={() => pin(note.id)}><Bookmark size={17} fill={pinned ? 'currentColor' : 'none'}/></button><button type="button" className="icon-button" aria-label={t('notes.editAria', {title: label})} onClick={() => setEdit(note)}><Pencil size={17}/></button><button type="button" className="icon-button destructive" aria-label={t('notes.deleteAria', {title: label})} onClick={() => setDeleting(note)}><Trash2 size={17}/></button></div>}</div>
      {note.body && <p className="note-body" dir="auto">{note.body}</p>}
      <div className="note-meta">{pinned && <span className="pin-badge">{t('notes.pinnedLabel')}</span>}{linkedTitle && <span className="link-chip" title={t('notes.linkChip', {title: linkedTitle})}><Link2 size={12}/><bdi>{linkedTitle}</bdi></span>}<span>{shortDay(dayKey(new Date(note.updatedAt)), locale)}</span><div className="tag-list">{note.tags.map((name) => <button type="button" className="tag" aria-pressed={chosen === name} key={name} onClick={() => setTag(chosen === name ? '' : name)}><Hash size={12}/><bdi>{name}</bdi></button>)}</div></div>
    </li>;
    })}</ul> : <Empty art="notes" icon={NotebookPen} title={search || chosen ? t('notes.emptySearch') : t('notes.empty')} text={search || chosen ? t('notes.emptySearchText') : t('notes.emptyText')}/>}
    {edit && <NoteEditor
      note={edit === 'new' ? undefined : edit}
      onClose={() => setEdit(null)}
      save={mutation.save}
      tasks={tasks}
      link={edit === 'new' ? null : linkFor(liveLinks, edit.id)}
      onLinkChange={(taskId) => {if (edit !== 'new') linkNote(edit.id, taskId);}}
      tagOptions={knownTags}
    />}
    {deleting && <ConfirmDelete name={deleting.title || t('notes.deleteName')} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)}/>}
  </div>;
}

/** Pages are memoized: their props are stable, so a clock tick elsewhere skips them. */
export const Notes = memo(NotesView);

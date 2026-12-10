import {useRef, useState} from 'react';
import {Bookmark, Hash, NotebookPen, Pencil, Plus, Search, Trash2, X} from 'lucide-react';
import {type Note, type NoteInput} from './api';
import {savedText} from './feedback';
import {useT} from './i18n/provider';
import {dayKey, shortDay} from './time';
import {isPinned, prunePins, readPins, sortPinned, togglePin as flipPin, writePins} from './pins';
import {ConfirmDelete, Empty, form, FormError, Label, Modal, SubmitButton, useFormDraft, useSubmit} from './ui';

export type NoteMutation = {save: (input: NoteInput, id?: number) => Promise<Note>; remove: (id: number) => Promise<unknown>};
const tagsFrom = (text: string) => [...new Set(text.split(/[،,;\n]/).map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean))];

export function NoteEditor({note, onClose, save}: {note?: Note; onClose: () => void; save: NoteMutation['save']}) {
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
      <Label id="note-title" text={t('notes.titleField')}><input id="note-title" name="title" dir="auto" maxLength={120} defaultValue={note?.title ?? seed.title} placeholder={t('notes.titlePlaceholder')} autoFocus/></Label>
      <Label id="note-body" text={t('notes.body')}><textarea id="note-body" name="body" dir="auto" className="note-textarea" defaultValue={note?.body ?? seed.body} rows={7} maxLength={12000} placeholder={t('notes.bodyPlaceholder')}/></Label>
      <Label id="note-tags" text={t('notes.tags')} hint={t('notes.tagsHint')}><input id="note-tags" name="tags" dir="auto" placeholder={t('notes.tagsPlaceholder')} maxLength={250} defaultValue={note?.tags.join(t('common.listSeparator')) ?? seed.tags}/></Label>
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

export function Notes({notes, mutation}: {notes: Note[]; mutation: NoteMutation}) {
  const {t, locale} = useT();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [edit, setEdit] = useState<Note | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Note | null>(null);
  const [pins, setPins] = useState<number[]>(readPins);
  const normalize = (value: string) => value.trim().normalize('NFKC').toLocaleLowerCase(locale).replace(/[ً-ٰـ]/g, '');
  const search = normalize(query);
  const knownTags = [...new Set(notes.flatMap((note) => note.tags))].sort((a, b) => a.localeCompare(b, locale));
  const chosen = knownTags.includes(tag) ? tag : '';
  const livePins = prunePins(pins, notes);
  const matches = notes.filter((note) => (!chosen || note.tags.includes(chosen)) && (!search || normalize(`${note.title} ${note.body} ${note.tags.join(' ')}`).includes(search)));
  const shown = sortPinned(matches, livePins, (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id);
  const pin = (id: number) => setPins((before) => writePins(flipPin(prunePins(before, notes), id)));
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3"><div><h1>{t('notes.title')}</h1><p>{t('notes.text')}</p></div><button className="button primary" type="button" onClick={() => setEdit('new')}><Plus size={18}/>{t('notes.new')}</button></div>
    <QuickCapture save={mutation.save}/>
    <div className="search-area">
      <label className="sr-only" htmlFor="search-notes">{t('notes.searchLabel')}</label>
      <div className="input-icon search-input"><Search size={20}/><input id="search-notes" type="search" dir="auto" placeholder={t('notes.searchPlaceholder')} value={query} onChange={(event) => setQuery(event.target.value)}/>{query && <button type="button" className="icon-button" aria-label={t('notes.clearSearch')} onClick={() => setQuery('')}><X size={18}/></button>}</div>
      {knownTags.length > 0 && <div className="tag-list"><button type="button" className="tag" aria-pressed={!chosen} onClick={() => setTag('')}>{t('notes.allTags')}</button>{knownTags.map((name) => <button type="button" className="tag" aria-pressed={chosen === name} key={name} onClick={() => setTag(chosen === name ? '' : name)}><Hash size={13}/><bdi>{name}</bdi></button>)}</div>}
    </div>
    {shown.length ? <ul className="items note-grid">{shown.map((note) => {
      const pending = note.id < 0;
      const pinned = !pending && isPinned(livePins, note.id);
      const label = note.title || t('notes.untitled');
      const pinLabel = t(pinned ? 'notes.unpinAria' : 'notes.pinAria', {title: label});
      return <li key={note.id} className={`note-card panel${pinned ? ' is-pinned' : ''}${pending ? ' is-pending' : ''}`} data-note-id={note.id}>
      <div className="flex items-start justify-between gap-2"><h3 dir="auto" className="min-w-0">{label}{pending && <span className="pending-badge">{t('offline.pendingBadge')}</span>}</h3>{pending ? null : <div className="row-actions"><button type="button" className={`icon-button pin-button${pinned ? ' is-on' : ''}`} aria-pressed={pinned} aria-label={pinLabel} title={pinLabel} onClick={() => pin(note.id)}><Bookmark size={17} fill={pinned ? 'currentColor' : 'none'}/></button><button type="button" className="icon-button" aria-label={t('notes.editAria', {title: label})} onClick={() => setEdit(note)}><Pencil size={17}/></button><button type="button" className="icon-button destructive" aria-label={t('notes.deleteAria', {title: label})} onClick={() => setDeleting(note)}><Trash2 size={17}/></button></div>}</div>
      {note.body && <p className="note-body" dir="auto">{note.body}</p>}
      <div className="note-meta">{pinned && <span className="pin-badge">{t('notes.pinnedLabel')}</span>}<span>{shortDay(dayKey(new Date(note.updatedAt)), locale)}</span><div className="tag-list">{note.tags.map((name) => <button type="button" className="tag" aria-pressed={chosen === name} key={name} onClick={() => setTag(chosen === name ? '' : name)}><Hash size={12}/><bdi>{name}</bdi></button>)}</div></div>
    </li>;
    })}</ul> : <Empty icon={NotebookPen} title={search || chosen ? t('notes.emptySearch') : t('notes.empty')} text={search || chosen ? t('notes.emptySearchText') : t('notes.emptyText')}/>}
    {edit && <NoteEditor note={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} save={mutation.save}/>}
    {deleting && <ConfirmDelete name={deleting.title || t('notes.deleteName')} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)}/>}
  </div>;
}

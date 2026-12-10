import {useState} from 'react';
import {Hash, NotebookPen, Pencil, Plus, Search, Trash2, X} from 'lucide-react';
import {type Note, type NoteInput} from './api';
import {savedText} from './feedback';
import {dayKey, shortDay} from './time';
import {ConfirmDelete, Empty, form, FormError, Label, Modal, SubmitButton, useSubmit} from './ui';

type Mutation = {save: (input: NoteInput, id?: number) => Promise<Note>; remove: (id: number) => Promise<unknown>};
const tagsFrom = (text: string) => [...new Set(text.split(/[،,\n]/).map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean))];

function NoteEditor({note, onClose, save}: {note?: Note; onClose: () => void; save: Mutation['save']}) {
  const submit = useSubmit(onClose);
  return <Modal title={note ? 'تعديل الملاحظة' : 'ملاحظة جديدة'} onClose={() => {if (!submit.busy) onClose();}}>
    <form className="form-stack" onSubmit={(event) => {
      const fields = form(event);
      void submit.run(() => save({title: String(fields.get('title')).trim(), body: String(fields.get('body')).trim(), tags: tagsFrom(String(fields.get('tags')))}, note?.id), savedText('note', note ? 'updated' : 'created'));
    }}>
      <Label id="note-title" text="العنوان (اختياري)"><input id="note-title" name="title" dir="auto" maxLength={120} defaultValue={note?.title} placeholder="عنوان قصير" autoFocus/></Label>
      <Label id="note-body" text="الملاحظة"><textarea id="note-body" name="body" dir="auto" className="note-textarea" defaultValue={note?.body} rows={7} maxLength={12000} placeholder="دوّن الفكرة كما هي"/></Label>
      <Label id="note-tags" text="الوسوم" hint="افصل بين الوسوم بفاصلة، مثل: قراءة، مشروع"><input id="note-tags" name="tags" dir="auto" placeholder="أضف وسومًا" maxLength={250} defaultValue={note?.tags.join('، ')}/></Label>
      <FormError error={submit.error}/>
      <div className="form-actions"><SubmitButton busy={submit.busy}>حفظ الملاحظة</SubmitButton><button type="button" onClick={onClose} className="button secondary" disabled={submit.busy}>إلغاء</button></div>
    </form>
  </Modal>;
}

export function QuickCapture({save}: {save: Mutation['save']}) {
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const submit = useSubmit(() => {setBody(''); setTags('');});
  return <form className="panel capture form-stack" onSubmit={(event) => {event.preventDefault(); if (body.trim()) void submit.run(() => save({title: '', body: body.trim(), tags: tagsFrom(tags)}), 'أُضيفت الملاحظة إلى صندوق الالتقاط.');}}>
    <div className="capture-heading"><NotebookPen size={21}/><h2>التقاط سريع</h2></div>
    <label className="sr-only" htmlFor="capture-body">فكرة سريعة</label>
    <textarea id="capture-body" dir="auto" placeholder="ما الفكرة التي تريد حفظها الآن؟" rows={3} maxLength={12000} value={body} onChange={(event) => setBody(event.target.value)}/>
    <div className="capture-row">
      <label className="sr-only" htmlFor="capture-tags">وسوم الفكرة (اختياري)</label>
      <div className="input-icon min-w-0"><Hash size={16}/><input id="capture-tags" dir="auto" placeholder="وسوم اختيارية" value={tags} maxLength={250} onChange={(event) => setTags(event.target.value)}/></div>
      <SubmitButton busy={submit.busy} disabled={!body.trim()}>حفظ الفكرة</SubmitButton>
    </div>
    <FormError error={submit.error}/>
  </form>;
}

export function Notes({notes, mutation}: {notes: Note[]; mutation: Mutation}) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [edit, setEdit] = useState<Note | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Note | null>(null);
  const normalize = (value: string) => value.trim().normalize('NFKC').toLocaleLowerCase().replace(/[ً-ٰٟـ]/g, '');
  const search = normalize(query);
  const knownTags = [...new Set(notes.flatMap((note) => note.tags))].sort((a, b) => a.localeCompare(b, 'ar'));
  const chosen = knownTags.includes(tag) ? tag : '';
  const shown = notes.filter((note) => (!chosen || note.tags.includes(chosen)) && (!search || normalize(`${note.title} ${note.body} ${note.tags.join(' ')}`).includes(search)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id);
  return <div className="content-stack">
    <div className="page-intro flex items-start justify-between gap-3"><div><h1>الملاحظات</h1><p>احفظ الأفكار واعثر عليها حين تحتاجها.</p></div><button className="button primary" type="button" onClick={() => setEdit('new')}><Plus size={18}/>ملاحظة</button></div>
    <QuickCapture save={mutation.save}/>
    <div className="search-area">
      <label className="sr-only" htmlFor="search-notes">ابحث في الملاحظات</label>
      <div className="input-icon search-input"><Search size={20}/><input id="search-notes" type="search" dir="auto" placeholder="ابحث في النص أو الوسوم" value={query} onChange={(event) => setQuery(event.target.value)}/>{query && <button type="button" className="icon-button" aria-label="مسح البحث" onClick={() => setQuery('')}><X size={18}/></button>}</div>
      {knownTags.length > 0 && <div className="tag-list"><button type="button" className="tag" aria-pressed={!chosen} onClick={() => setTag('')}>الكل</button>{knownTags.map((name) => <button type="button" className="tag" aria-pressed={chosen === name} key={name} onClick={() => setTag(chosen === name ? '' : name)}><Hash size={13}/><bdi>{name}</bdi></button>)}</div>}
    </div>
    {shown.length ? <ul className="items note-grid">{shown.map((note) => <li key={note.id} className="note-card panel" data-note-id={note.id}>
      <div className="flex items-start justify-between gap-2"><h3 dir="auto" className="min-w-0">{note.title || 'ملاحظة بلا عنوان'}</h3><div className="row-actions"><button type="button" className="icon-button" aria-label={`تعديل ${note.title}`} onClick={() => setEdit(note)}><Pencil size={17}/></button><button type="button" className="icon-button destructive" aria-label={`حذف ${note.title}`} onClick={() => setDeleting(note)}><Trash2 size={17}/></button></div></div>
      {note.body && <p className="note-body" dir="auto">{note.body}</p>}
      <div className="note-meta"><span>{shortDay(dayKey(new Date(note.updatedAt)))}</span><div className="tag-list">{note.tags.map((name) => <button type="button" className="tag" aria-pressed={chosen === name} key={name} onClick={() => setTag(chosen === name ? '' : name)}><Hash size={12}/><bdi>{name}</bdi></button>)}</div></div>
    </li>)}</ul> : <Empty icon={NotebookPen} title={search || chosen ? 'لا نتائج مطابقة' : 'لا ملاحظات بعد'} text={search || chosen ? 'جرّب كلمة أخرى أو اعرض كل الوسوم.' : 'ابدأ بفكرة قصيرة في صندوق الالتقاط السريع.'}/>}
    {edit && <NoteEditor note={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} save={mutation.save}/>}
    {deleting && <ConfirmDelete name={deleting.title || 'الملاحظة'} onClose={() => setDeleting(null)} onDelete={() => mutation.remove(deleting.id)} success={savedText('note', 'deleted')}/>}
  </div>;
}

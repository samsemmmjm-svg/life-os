import {useEffect, useMemo, useRef, useState} from 'react';
import {BarChart3, ClipboardList, House, NotebookPen, Plus, Search, Sprout, Timer} from 'lucide-react';
import type {Data} from './api';
import {useT} from './i18n/provider';
import {excerpt, searchAll, type SearchHit} from './search';
import {Modal} from './ui';

type Item = {id: string; label: string; detail?: string; kind: string; run: () => void};

/**
 * B1 + B2: one palette for search, page jumps and quick capture. It reuses the
 * existing editors through callbacks, so nothing is duplicated.
 */
export function CommandPalette({data, onClose, onNewTask, onNewNote, onSearch, onStartFocus, onNavigate}: {
  data: Data;
  onClose: () => void;
  onNewTask: (title: string) => void;
  onNewNote: (title: string) => void;
  onSearch: (hash: string, query: string) => void;
  onStartFocus: () => void;
  onNavigate: (hash: string) => void;
}) {
  const {t, locale} = useT();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trimmed = query.trim();
  const hits = useMemo(() => searchAll(data, query, locale), [data, query, locale]);

  const openHit = (hit: SearchHit) => {onSearch(hit.hash, trimmed); onClose();};
  const items = useMemo<Item[]>(() => {
    const commands: Item[] = trimmed
      ? [
        {id: 'new-task', label: t('palette.newTask', {query: trimmed}), kind: t('palette.commands'), run: () => {onNewTask(trimmed); onClose();}},
        {id: 'new-note', label: t('palette.newNote', {query: trimmed}), kind: t('palette.commands'), run: () => {onNewNote(trimmed); onClose();}},
      ]
      : [
        {id: 'new-task', label: t('palette.newTaskEmpty'), kind: t('palette.commands'), run: () => {onNewTask(''); onClose();}},
        {id: 'new-note', label: t('palette.newNoteEmpty'), kind: t('palette.commands'), run: () => {onNewNote(''); onClose();}},
        {id: 'focus', label: t('palette.startFocus'), kind: t('palette.commands'), run: () => {onStartFocus(); onClose();}},
        {id: 'nav-home', label: t('nav.home'), kind: t('palette.commands'), run: () => {onNavigate('#home'); onClose();}},
        {id: 'nav-tasks', label: t('nav.tasks'), kind: t('palette.commands'), run: () => {onNavigate('#tasks'); onClose();}},
        {id: 'nav-notes', label: t('nav.notes'), kind: t('palette.commands'), run: () => {onNavigate('#notes'); onClose();}},
        {id: 'nav-habits', label: t('nav.habits'), kind: t('palette.commands'), run: () => {onNavigate('#habits'); onClose();}},
        {id: 'nav-focus', label: t('nav.focus'), kind: t('palette.commands'), run: () => {onNavigate('#focus'); onClose();}},
        {id: 'nav-stats', label: t('stats.open'), kind: t('palette.commands'), run: () => {onNavigate('#stats'); onClose();}},
      ];
    const results: Item[] = hits.map((hit) => ({
      id: `${hit.kind}-${hit.id}`,
      label: hit.title || t('notes.untitled'),
      detail: excerpt(hit),
      kind: hit.kind === 'task' ? t('palette.kindTask') : hit.kind === 'note' ? t('palette.kindNote') : hit.kind === 'habit' ? t('palette.kindHabit') : t('palette.kindSession'),
      run: () => openHit(hit),
    }));
    return [...commands, ...results];
  }, [hits, onNavigate, onNewNote, onNewTask, onStartFocus, onClose, t, trimmed]);

  useEffect(() => {input.current?.focus();}, []);
  useEffect(() => {setActive(0);}, [query]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({block: 'nearest'});
  }, [active]);

  const move = (step: number) => setActive((current) => items.length ? (current + step + items.length) % items.length : 0);

  return <Modal title={t('palette.title')} onClose={onClose}>
    <div className="form-stack palette">
      <label className="sr-only" htmlFor="palette-input">{t('palette.placeholder')}</label>
      <div className="input-icon">
        <Search size={19}/>
        <input
          ref={input}
          id="palette-input"
          type="search"
          dir="auto"
          autoFocus
          autoComplete="off"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={items[active] ? `palette-${items[active].id}` : undefined}
          placeholder={t('palette.placeholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {event.preventDefault(); move(1);}
            else if (event.key === 'ArrowUp') {event.preventDefault(); move(-1);}
            else if (event.key === 'Enter') {
              event.preventDefault();
              items[active]?.run();
            }
          }}
        />
      </div>
      {items.length ? <ul className="palette-list" id="palette-list" ref={list} role="listbox" aria-label={trimmed ? t('palette.results') : t('palette.commands')}>
        {items.map((item, index) => <li key={item.id} id={`palette-${item.id}`} role="option" aria-selected={index === active} data-active={index === active}>
          <button type="button" className="palette-item" onMouseMove={() => setActive(index)} onClick={item.run}>
            <span className="palette-icon">{item.detail !== undefined ? <Search size={16}/> : item.id === 'new-task' ? <Plus size={16}/> : item.id === 'new-note' ? <NotebookPen size={16}/> : item.id === 'focus' ? <Timer size={16}/> : item.id === 'nav-home' ? <House size={16}/> : item.id === 'nav-tasks' ? <ClipboardList size={16}/> : item.id === 'nav-stats' ? <BarChart3 size={16}/> : item.id.startsWith('nav') ? <Sprout size={16}/> : <Search size={16}/>}</span>
            <span className="palette-text"><b dir="auto">{item.label}</b>{item.detail && <small dir="auto">{item.detail}</small>}</span>
            <span className="palette-kind">{item.kind}</span>
          </button>
        </li>)}
      </ul> : <p className="muted" role="status">{t('palette.empty')}</p>}
      <p className="muted palette-hint">{t('palette.hint')}</p>
    </div>
  </Modal>;
}

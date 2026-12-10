import type {Note} from './api';
import type {Locale} from './i18n/index.ts';
import {sortPinned} from './pins.ts';

export type NoteSort = 'updated' | 'oldest' | 'title';
export const notesSortKey = 'masar.notes.sort.v1';
export const notesViewKey = 'masar.notes.view.v1';
export type NotesView = 'cards' | 'compact';

type PrefStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};
const prefStore = (): PrefStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function readNoteSort(storage: PrefStorage | null = prefStore()): NoteSort {
  try {
    const value = storage?.getItem(notesSortKey);
    return isNoteSort(value) ? value : 'updated';
  } catch {
    return 'updated';
  }
}

export function writeNoteSort(sort: NoteSort, storage: PrefStorage | null = prefStore()): NoteSort {
  try {
    storage?.setItem(notesSortKey, sort);
  } catch {
    // Preferences are optional.
  }
  return sort;
}

export function readNoteView(storage: PrefStorage | null = prefStore()): NotesView {
  try {
    return storage?.getItem(notesViewKey) === 'compact' ? 'compact' : 'cards';
  } catch {
    return 'cards';
  }
}

export function writeNoteView(view: NotesView, storage: PrefStorage | null = prefStore()): NotesView {
  try {
    storage?.setItem(notesViewKey, view);
  } catch {
    // Preferences are optional.
  }
  return view;
}

export const noteSorts: readonly NoteSort[] = ['updated', 'oldest', 'title'];
export const isNoteSort = (value: unknown): value is NoteSort => typeof value === 'string' && (noteSorts as readonly string[]).includes(value);

/** Pinned notes stay first; the chosen order applies inside each group. */
export function sortNotes(notes: Note[], pins: number[], sort: NoteSort, locale: Locale): Note[] {
  const compare = sort === 'oldest'
    ? (a: Note, b: Note) => a.updatedAt.localeCompare(b.updatedAt) || a.id - b.id
    : sort === 'title'
      ? (a: Note, b: Note) => (a.title || a.body).localeCompare(b.title || b.body, locale) || b.id - a.id
      : (a: Note, b: Note) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id;
  return sortPinned(notes, pins, compare);
}

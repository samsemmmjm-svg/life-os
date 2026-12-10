// Note ↔ task links, kept on the device so the SQLite schema stays untouched.
export const linksKey = 'masar.links.v1';

type LinkStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};
export type NoteLinks = Record<string, number>;

const store = (): LinkStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function parseLinks(raw: string | null): NoteLinks {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const links: NoteLinks = {};
    for (const [noteId, taskId] of Object.entries(parsed as Record<string, unknown>)) {
      if (!/^\d+$/u.test(noteId)) continue;
      if (typeof taskId !== 'number' || !Number.isInteger(taskId) || taskId <= 0) continue;
      links[noteId] = taskId;
    }
    return links;
  } catch {
    return {};
  }
}

export const linkFor = (links: NoteLinks, noteId: number): number | null => links[String(noteId)] ?? null;

/** Sets or clears the link of one note without touching the others. */
export function setNoteLink(links: NoteLinks, noteId: number, taskId: number | null): NoteLinks {
  const next = {...links};
  if (taskId === null) delete next[String(noteId)];
  else next[String(noteId)] = taskId;
  return next;
}

export function toggleLink(links: NoteLinks, noteId: number, taskId: number): NoteLinks {
  const next = {...links};
  if (next[String(noteId)] === taskId) delete next[String(noteId)];
  else next[String(noteId)] = taskId;
  return next;
}

/** How many notes point at a task, for the badge on the task row. */
export const notesForTask = (links: NoteLinks, taskId: number) => Object.values(links).filter((id) => id === taskId).length;

export function pruneLinks(links: NoteLinks, notes: {id: number}[], tasks: {id: number}[]): NoteLinks {
  const liveNotes = new Set(notes.map((note) => note.id));
  const liveTasks = new Set(tasks.map((task) => task.id));
  const next: NoteLinks = {};
  for (const [noteId, taskId] of Object.entries(links)) {
    if (liveNotes.has(Number(noteId)) && liveTasks.has(taskId)) next[noteId] = taskId;
  }
  return next;
}

export function readLinks(storage: LinkStorage | null = store()): NoteLinks {
  if (!storage) return {};
  try {
    return parseLinks(storage.getItem(linksKey));
  } catch {
    return {};
  }
}

export function writeLinks(links: NoteLinks, storage: LinkStorage | null = store()): NoteLinks {
  if (storage) {
    try {
      storage.setItem(linksKey, JSON.stringify(links));
    } catch {
      // Links are a convenience; losing them must never break saving.
    }
  }
  return links;
}

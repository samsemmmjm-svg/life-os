// One search box over tasks, notes and habits. Pure so the ranking rules stay
// testable under `node --test`.
import type {Habit, Note, Session, Task} from './api';
import type {Locale} from './i18n/index.ts';
import {normalize} from './taskFilter.ts';

export type SearchKind = 'task' | 'note' | 'habit' | 'session';
export type SearchHit = {kind: SearchKind; id: number | string; title: string; detail: string; hash: string};
export type SearchData = {tasks: Task[]; notes: Note[]; habits: Habit[]; sessions?: Session[]};

export const searchHash: Record<SearchKind, string> = {task: '#tasks', note: '#notes', habit: '#habits', session: '#focus'};

export function searchAll(data: SearchData, query: string, locale: Locale, limitPerKind = 6): SearchHit[] {
  const needle = normalize(query, locale);
  if (!needle) return [];
  const hits: SearchHit[] = [];

  for (const task of [...data.tasks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id)) {
    if (!normalize(`${task.title} ${task.details}`, locale).includes(needle)) continue;
    hits.push({kind: 'task', id: task.id, title: task.title, detail: task.details, hash: searchHash.task});
    if (hits.filter((hit) => hit.kind === 'task').length >= limitPerKind) break;
  }
  for (const note of [...data.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id)) {
    if (!normalize(`${note.title} ${note.body} ${note.tags.join(' ')}`, locale).includes(needle)) continue;
    hits.push({kind: 'note', id: note.id, title: note.title || note.body.split('\n')[0] || '', detail: note.body, hash: searchHash.note});
    if (hits.filter((hit) => hit.kind === 'note').length >= limitPerKind) break;
  }
  for (const habit of data.habits) {
    if (!normalize(`${habit.name} ${habit.description}`, locale).includes(needle)) continue;
    hits.push({kind: 'habit', id: habit.id, title: habit.name, detail: habit.description, hash: searchHash.habit});
    if (hits.filter((hit) => hit.kind === 'habit').length >= limitPerKind) break;
  }
  for (const session of [...(data.sessions ?? [])].sort((a, b) => b.endedAt.localeCompare(a.endedAt))) {
    if (!normalize(`${session.label} ${session.date}`, locale).includes(needle)) continue;
    hits.push({kind: 'session', id: session.id, title: session.label, detail: `${session.date} · ${session.minutes}`, hash: searchHash.session});
    if (hits.filter((hit) => hit.kind === 'session').length >= limitPerKind) break;
  }
  return hits;
}

/** Focus history filter: matches the session title, its day and an optional extra text. */
export function filterSessions<T extends {date: string; minutes: number}>(sessions: T[], query: string, locale: Locale, text: (session: T) => string = () => ''): T[] {
  const needle = normalize(query, locale);
  if (!needle) return sessions;
  return sessions.filter((session) => normalize(`${text(session)} ${session.date} ${session.minutes}`, locale).includes(needle));
}

/** The line shown under a result: the matching text, trimmed to one short line. */
export const excerpt = (hit: SearchHit, width = 90) => {
  const text = hit.detail.replace(/\s+/gu, ' ').trim();
  if (!text) return '';
  return text.length > width ? `${text.slice(0, width - 1)}…` : text;
};

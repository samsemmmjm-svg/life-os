// Deferred deletion: a row disappears from the UI at once but the DELETE only
// leaves the browser after the undo window closes. Pure helpers keep the
// screen filtering testable without a DOM.
export const undoWindow = 10_000;

export type UndoEntity = 'tasks' | 'notes' | 'habits' | 'sessions';
export type Hidden = ReadonlySet<string>;

export const pendingKey = (entity: UndoEntity, id: string | number) => `${entity}:${id}`;

export function hideKey(hidden: Hidden, key: string): Hidden {
  if (hidden.has(key)) return hidden;
  return new Set([...hidden, key]);
}

export function showKey(hidden: Hidden, key: string): Hidden {
  if (!hidden.has(key)) return hidden;
  const next = new Set(hidden);
  next.delete(key);
  return next;
}

type Rows<T extends {id: number | string}> = T[];

const without = <T extends {id: number | string}>(rows: Rows<T>, hidden: Hidden, entity: UndoEntity): Rows<T> =>
  rows.filter((row) => !hidden.has(pendingKey(entity, row.id)));

type DataShape = {tasks: {id: number}[]; notes: {id: number}[]; habits: {id: number}[]; sessions: {id: string}[]};

/** The same snapshot the pages read, minus rows waiting out their undo window. */
export function visibleData<T extends DataShape>(data: T, hidden: Hidden): T {
  if (!hidden.size) return data;
  return {
    ...data,
    tasks: without(data.tasks, hidden, 'tasks'),
    notes: without(data.notes, hidden, 'notes'),
    habits: without(data.habits, hidden, 'habits'),
    sessions: without(data.sessions, hidden, 'sessions'),
  };
}

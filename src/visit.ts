// "Since your last visit" summary, kept on the device.
export const visitKey = 'masar.lastVisit.v1';
export const visitGap = 6 * 60 * 60 * 1000;

type VisitStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

const store = (): VisitStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function readVisit(storage: VisitStorage | null = store()): number | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(visitKey);
    const value = Number(raw);
    return raw && Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function writeVisit(at: number = Date.now(), storage: VisitStorage | null = store()): number {
  if (storage) {
    try {
      storage.setItem(visitKey, String(at));
    } catch {
      // Nothing to remember without storage.
    }
  }
  return at;
}

/** Only summarise after a real absence, so a quick reload stays quiet. */
export const shouldSummarize = (last: number | null, now: number = Date.now(), gap = visitGap) =>
  last !== null && Number.isFinite(last) && now - last >= gap;

type ChangeShape = {tasks: {updatedAt: string}[]; notes: {updatedAt: string}[]; habits: {updatedAt: string}[]; sessions: {endedAt: string}[]};

/** Rows touched since the last visit: updated tasks/notes/habits plus finished sessions. */
export function changedSince(data: ChangeShape, since: number): number {
  const stamp = new Date(since).toISOString();
  return [...data.tasks, ...data.notes, ...data.habits].filter((row) => row.updatedAt > stamp).length
    + data.sessions.filter((session) => session.endedAt > stamp).length;
}

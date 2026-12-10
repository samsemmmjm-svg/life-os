// A read-only copy of the last successful bootstrap, so the app still opens
// when the server or the network is down. Pure and injectable for tests.

export const snapshotKey = 'masar.snapshot.v1';
/** A snapshot bigger than this is not worth keeping in localStorage. */
export const snapshotLimit = 2_000_000;
/** After this many hours the copy is still shown, but the banner warns louder. */
export const snapshotFreshFor = 12 * 3_600_000;

export type Snapshot<T> = {savedAt: number; date: string; data: T};

type SnapshotStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
};

const store = (): SnapshotStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;

/** Reads the cached bootstrap, ignoring anything that is not shaped exactly like one. */
export function readSnapshot<T>(storage: SnapshotStorage | null = store()): Snapshot<T> | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(snapshotKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const candidate = parsed as Partial<Snapshot<T>>;
    if (typeof candidate.savedAt !== 'number' || !Number.isFinite(candidate.savedAt)) return null;
    if (typeof candidate.date !== 'string' || !dayPattern.test(candidate.date)) return null;
    if (!candidate.data || typeof candidate.data !== 'object') return null;
    return candidate as Snapshot<T>;
  } catch {
    return null;
  }
}

/** Stores a bootstrap copy; a full or blocked storage is not an error. */
export function writeSnapshot<T>(date: string, data: T, storage: SnapshotStorage | null = store(), now = Date.now()): Snapshot<T> | null {
  if (!storage || !dayPattern.test(date)) return null;
  const snapshot: Snapshot<T> = {savedAt: now, date, data};
  try {
    const raw = JSON.stringify(snapshot);
    if (raw.length > snapshotLimit) return null;
    storage.setItem(snapshotKey, raw);
    return snapshot;
  } catch {
    return null;
  }
}

export function clearSnapshot(storage: SnapshotStorage | null = store()): void {
  if (!storage?.removeItem) return;
  try {
    storage.removeItem(snapshotKey);
  } catch {
    // Nothing to do: the copy is only a convenience.
  }
}

/** A snapshot is only usable for the day it was taken; yesterday's tasks are not today's. */
export function snapshotFor<T>(snapshot: Snapshot<T> | null, date: string): Snapshot<T> | null {
  return snapshot && snapshot.date === date ? snapshot : null;
}

export const snapshotAge = (savedAt: number, now = Date.now()) => Math.max(0, now - savedAt);

export const snapshotIsOld = (savedAt: number, now = Date.now(), limit = snapshotFreshFor) => snapshotAge(savedAt, now) > limit;

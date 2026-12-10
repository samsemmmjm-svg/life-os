// When did the browser last hear from the server? Shown in the data menu with
// a manual "send now" action. Pure and injectable.

export const syncKey = 'masar.sync.v1';

type SyncStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

const store = (): SyncStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function readLastSync(storage: SyncStorage | null = store()): number | null {
  if (!storage) return null;
  try {
    const value = Number(storage.getItem(syncKey));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function writeLastSync(at = Date.now(), storage: SyncStorage | null = store()): number {
  if (storage) {
    try {
      storage.setItem(syncKey, String(at));
    } catch {
      // The timestamp is a convenience only.
    }
  }
  return at;
}

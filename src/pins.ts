export const pinKey = 'masar.notes.pinned.v1';
export const taskPinKey = 'masar.tasks.pinned.v1';
export const pinLimit = 500;

type PinStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

const store = (): PinStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** Tolerates missing, corrupt or foreign data: pins are a convenience, never state to trust. */
export function parsePins(raw: string | null): number[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<number>();
  const pins: number[] = [];
  for (const value of parsed) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0 || seen.has(value)) continue;
    seen.add(value);
    pins.push(value);
    if (pins.length >= pinLimit) break;
  }
  return pins;
}

export const isPinned = (pins: number[], id: number) => pins.includes(id);

export function togglePin(pins: number[], id: number): number[] {
  return isPinned(pins, id) ? pins.filter((pin) => pin !== id) : [...pins, id].slice(-pinLimit);
}

/** Drops ids whose note no longer exists, so deleted notes never linger. */
export const prunePins = (pins: number[], notes: {id: number}[]) => {
  const live = new Set(notes.map((note) => note.id));
  return pins.filter((id) => live.has(id));
};

/** Pinned notes first, then the caller's own ordering inside each group. */
export function sortPinned<T extends {id: number}>(items: T[], pins: number[], compare: (a: T, b: T) => number): T[] {
  const pinned = new Set(pins);
  return [...items].sort((a, b) => {
    const pa = pinned.has(a.id);
    const pb = pinned.has(b.id);
    if (pa !== pb) return pa ? -1 : 1;
    return compare(a, b);
  });
}

export function readPins(storage: PinStorage | null = store(), key: string = pinKey): number[] {
  if (!storage) return [];
  try {
    return parsePins(storage.getItem(key));
  } catch {
    return [];
  }
}

export function writePins(pins: number[], storage: PinStorage | null = store(), key: string = pinKey): number[] {
  if (storage) {
    try {
      storage.setItem(key, JSON.stringify(pins));
    } catch {
      // Private mode or a full quota: pins stay in memory for this open.
    }
  }
  return pins;
}

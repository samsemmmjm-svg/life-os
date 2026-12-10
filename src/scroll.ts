// Remember where each page was left, per browser tab. Pure and injectable.

export const scrollKey = 'masar.scroll.v1';
export const scrollPages = ['home', 'tasks', 'notes', 'habits', 'focus', 'stats'] as const;

export type ScrollMap = Record<string, number>;

type ScrollStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

const store = (): ScrollStorage | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
};

/** Only real pages and sane offsets are kept, so a corrupt entry cannot jump the view. */
export function readScroll(storage: ScrollStorage | null = store()): ScrollMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(scrollKey);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const map: ScrollMap = {};
    for (const [page, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!(scrollPages as readonly string[]).includes(page)) continue;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) continue;
      map[page] = Math.round(value);
    }
    return map;
  } catch {
    return {};
  }
}

export function writeScroll(page: string, top: number, storage: ScrollStorage | null = store()): ScrollMap {
  const map = readScroll(storage);
  if (!(scrollPages as readonly string[]).includes(page)) return map;
  if (!Number.isFinite(top) || top < 0) return map;
  const next = {...map, [page]: Math.round(top)};
  if (storage) {
    try {
      storage.setItem(scrollKey, JSON.stringify(next));
    } catch {
      // Losing a scroll offset is harmless.
    }
  }
  return next;
}

export const scrollTopFor = (map: ScrollMap, page: string) => map[page] ?? 0;

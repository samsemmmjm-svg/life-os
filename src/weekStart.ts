// Which day starts the week: Sunday or Monday. Stored on the device and used by
// the weekly plan, the review card and the "this week" report range.

export const weekStartKey = 'masar.weekStart.v1';
export type WeekStart = 'sun' | 'mon';
export const defaultWeekStart: WeekStart = 'mon';
export const weekStartOptions: readonly WeekStart[] = ['sun', 'mon'];

type WeekStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

const store = (): WeekStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export const isWeekStart = (value: unknown): value is WeekStart => value === 'sun' || value === 'mon';

export function readWeekStart(storage: WeekStorage | null = store()): WeekStart {
  if (!storage) return defaultWeekStart;
  try {
    const saved = storage.getItem(weekStartKey);
    return isWeekStart(saved) ? saved : defaultWeekStart;
  } catch {
    return defaultWeekStart;
  }
}

export function writeWeekStart(value: WeekStart, storage: WeekStorage | null = store()): WeekStart {
  const chosen = isWeekStart(value) ? value : defaultWeekStart;
  if (storage) {
    try {
      storage.setItem(weekStartKey, chosen);
    } catch {
      // Falling back to the default week start is harmless.
    }
  }
  return chosen;
}

/** 0 for Sunday, 1 for Monday — the same numbering `Date#getDay` uses. */
export const weekStartIndex = (start: WeekStart) => start === 'sun' ? 0 : 1;

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** The first day of the calendar week that contains `date`. */
export function weekStartOf(date: string, start: WeekStart = defaultWeekStart): string {
  const value = new Date(`${date}T12:00:00`);
  const offset = (value.getDay() - weekStartIndex(start) + 7) % 7;
  value.setDate(value.getDate() - offset);
  return dayKey(value);
}

const parse = (date: string) => new Date(`${date}T12:00:00`);
const shift = (date: string, days: number) => {
  const value = parse(date);
  value.setDate(value.getDate() + days);
  return dayKey(value);
};

/** From the week start up to `date`: the review never counts the future. */
export const weekWindow = (date: string, start: WeekStart = defaultWeekStart) => ({start: weekStartOf(date, start), end: date});

/** The whole previous calendar week. */
export function previousWeekWindow(date: string, start: WeekStart = defaultWeekStart) {
  const end = shift(weekStartOf(date, start), -1);
  return {start: weekStartOf(end, start), end};
}

/** Inclusive length of a window, in days. */
export const windowDays = (window: {start: string; end: string}) =>
  Math.max(1, Math.round((parse(window.end).getTime() - parse(window.start).getTime()) / 86_400_000) + 1);

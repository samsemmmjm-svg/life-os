// Pure statistics helpers for the insights page: goals, deltas, best slots,
// heat levels, tag counts and a simple projection. No React, no DOM.
import {shiftDay} from './time.ts';

export type Goals = {minutes: number; tasks: number};
export const goalsKey = 'masar.goals.v1';
export const defaultGoals: Goals = {minutes: 300, tasks: 15};
const minuteCap = 100_000;
const taskCap = 1_000;
const goalNumber = (value: unknown, fallback: number, cap: number) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(cap, Math.max(0, Math.round(number))) : fallback;
};

export const clampGoals = (goals: Partial<Goals> | null | undefined): Goals => ({
  minutes: goalNumber(goals?.minutes, defaultGoals.minutes, minuteCap),
  tasks: goalNumber(goals?.tasks, defaultGoals.tasks, taskCap),
});

type GoalsStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};
const store = (): GoalsStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function readGoals(storage: GoalsStorage | null = store()): Goals {
  if (!storage) return defaultGoals;
  try {
    const raw = storage.getItem(goalsKey);
    if (!raw) return defaultGoals;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return defaultGoals;
    return clampGoals(parsed as Partial<Goals>);
  } catch {
    return defaultGoals;
  }
}

export function writeGoals(goals: Partial<Goals>, storage: GoalsStorage | null = store()): Goals {
  const clamped = clampGoals(goals);
  if (storage) {
    try {
      storage.setItem(goalsKey, JSON.stringify(clamped));
    } catch {
      // Goals are a preference; failing to store them must not break the page.
    }
  }
  return clamped;
}

export type Totals = {minutes: number; tasksDone: number; sessions: number};
type SessionShape = {kind: string; minutes: number; date: string; endedAt: string};
type TaskShape = {status: string; completedDate: string | null};

export const totalsBetween = (sessions: SessionShape[], tasks: TaskShape[], start: string, end: string): Totals => {
  const focus = sessions.filter((session) => session.kind === 'focus' && session.date >= start && session.date <= end);
  return {
    minutes: focus.reduce((sum, session) => sum + session.minutes, 0),
    sessions: focus.length,
    tasksDone: tasks.filter((task) => task.status === 'done' && task.completedDate !== null && task.completedDate >= start && task.completedDate <= end).length,
  };
};

export type Window = {start: string; end: string};

/** Two equal windows ending on `end`: the last `days` and the `days` before them. */
export const rangeWindows = (end: string, days: number) => ({
  current: {start: shiftDay(end, -(days - 1)), end},
  previous: {start: shiftDay(end, -(2 * days - 1)), end: shiftDay(end, -days)},
});

/** The seven days ending on `end`, plus the seven before it. */
export const weekWindows = (end: string) => rangeWindows(end, 7);

export const averagePerDay = (minutes: number, days: number) => days > 0 ? minutes / days : 0;

export type Streaks = {current: number; longest: number};

/** Consecutive days with focus minutes: the run ending on the last day, and the best in the window. */
export function streaks(days: {date: string; minutes: number}[]): Streaks {
  let current = 0;
  let longest = 0;
  let run = 0;
  for (const day of days) {
    if (day.minutes > 0) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }
  for (let index = days.length - 1; index >= 0; index -= 1) {
    if (days[index].minutes > 0) current += 1;
    else break;
  }
  return {current, longest};
}

export type DayTotal = {date: string; minutes: number};

/** The busiest focus days, most minutes first, newest first on ties. */
export function bestDays(sessions: SessionShape[], limit = 5): DayTotal[] {
  const buckets = new Map<string, number>();
  for (const session of sessions) {
    if (session.kind !== 'focus') continue;
    buckets.set(session.date, (buckets.get(session.date) ?? 0) + session.minutes);
  }
  return [...buckets.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))
    .slice(0, Math.max(0, limit))
    .map(([date, minutes]) => ({date, minutes}));
}

type CsvSession = {kind: string; minutes: number; date: string; label?: string};
type CsvTask = {title: string; status: string; dueDate: string | null; completedDate: string | null};
type CsvNote = {title: string; tags: string[]; createdAt: string};

const csvCell = (value: string | number | null | undefined) => {
  const text = value == null ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** A UTF-8 CSV (with BOM so Excel reads Arabic) of sessions, tasks and notes. */
export function statsCsv(input: {sessions: CsvSession[]; tasks: CsvTask[]; notes: CsvNote[]}): string {
  const rows: (string | number)[][] = [['type', 'date', 'title', 'detail', 'minutes']];
  for (const session of input.sessions) {
    rows.push(['session', session.date, session.label ?? '', session.kind, session.minutes]);
  }
  for (const task of input.tasks) {
    rows.push(['task', task.completedDate ?? task.dueDate ?? '', task.title, task.status, '']);
  }
  for (const note of input.notes) {
    rows.push(['note', note.createdAt.slice(0, 10), note.title, note.tags.join(' '), '']);
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export type Delta = {change: number; pct: number | null};

/** Percentage is unknown when the previous period had nothing to compare with. */
export function delta(current: number, previous: number): Delta {
  const change = current - previous;
  if (previous === 0) return {change, pct: change === 0 ? 0 : null};
  return {change, pct: Math.round((change / previous) * 100)};
}

export type Progress = {value: number; goal: number; pct: number; remaining: number};
export const progress = (value: number, goal: number): Progress => ({
  value,
  goal,
  pct: goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0,
  remaining: Math.max(0, goal - value),
});

type FocusSession = {kind: string; minutes: number; endedAt: string};
const startOf = (session: FocusSession) => new Date(new Date(session.endedAt).getTime() - session.minutes * 60_000);

/** Hour of day (0–23) that gathered the most focus minutes, by session start. */
export function bestHour(sessions: FocusSession[]): {hour: number | null; minutes: number} {
  const perHour = new Array<number>(24).fill(0);
  for (const session of sessions) {
    if (session.kind !== 'focus') continue;
    perHour[startOf(session).getHours()] += session.minutes;
  }
  let hour: number | null = null;
  let minutes = 0;
  perHour.forEach((value, index) => {
    if (value > minutes) {minutes = value; hour = index;}
  });
  return {hour, minutes};
}

/** Weekday (0 = Sunday) that gathered the most focus minutes. */
export function bestWeekday(sessions: FocusSession[]): {weekday: number | null; minutes: number} {
  const perDay = new Array<number>(7).fill(0);
  for (const session of sessions) {
    if (session.kind !== 'focus') continue;
    perDay[startOf(session).getDay()] += session.minutes;
  }
  let weekday: number | null = null;
  let minutes = 0;
  perDay.forEach((value, index) => {
    if (value > minutes) {minutes = value; weekday = index;}
  });
  return {weekday, minutes};
}

export type HeatDay = {date: string; minutes: number};

/** Consecutive days ending on `end`, oldest first, with focus minutes per day. */
export function heatmap(sessions: SessionShape[], end: string, days = 84): HeatDay[] {
  const start = shiftDay(end, -(days - 1));
  const buckets = new Map<string, number>();
  for (const session of sessions) {
    if (session.kind !== 'focus' || session.date < start || session.date > end) continue;
    buckets.set(session.date, (buckets.get(session.date) ?? 0) + session.minutes);
  }
  return Array.from({length: days}, (_, index) => {
    const date = shiftDay(start, index);
    return {date, minutes: buckets.get(date) ?? 0};
  });
}

/** Five steps, relative to the busiest day in the window. */
export function heatLevel(minutes: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0 || max <= 0) return 0;
  const ratio = minutes / max;
  if (ratio > 0.75) return 4;
  if (ratio > 0.5) return 3;
  if (ratio > 0.25) return 2;
  return 1;
}

export type TagCount = {tag: string; count: number};
export function topTags(notes: {tags: string[]}[], limit = 5): TagCount[] {
  const counts = new Map<string, number>();
  for (const note of notes) {
    for (const tag of new Set(note.tags)) {
      if (!tag.trim()) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({tag, count}))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}

export type MonthCount = {month: string; count: number};
/** Notes created per month, oldest first, ending with the month of `end`. */
export function notesByMonth(notes: {createdAt: string}[], end: string, months = 6): MonthCount[] {
  const [year, month] = end.split('-').map(Number);
  const keys: string[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(year, month - 1 - offset, 1);
    keys.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
  }
  const counts = new Map(keys.map((key) => [key, 0]));
  for (const note of notes) {
    const key = typeof note.createdAt === 'string' ? note.createdAt.slice(0, 7) : '';
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return keys.map((key) => ({month: key, count: counts.get(key) ?? 0}));
}

/** At the current pace, how many days until the weekly goal is met. */
export function projection(recentMinutes: number, goal: number, days = 7): {perDay: number; daysLeft: number | null} {
  const perDay = days > 0 ? recentMinutes / days : 0;
  if (goal <= 0) return {perDay, daysLeft: 0};
  if (perDay <= 0) return {perDay, daysLeft: null};
  const left = Math.max(0, goal - recentMinutes);
  return {perDay, daysLeft: Math.ceil(left / perDay)};
}

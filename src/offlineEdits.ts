// Optimistic rows for edits made while the server is unreachable: the UI shows
// the change immediately and the outbox replays it later. Pure and testable.
import {shiftDay} from './time.ts';

type TaskShape = {id: number; status: string; completedDate: string | null; updatedAt: string};
type TaskEdit = {status: string; dueDate: string | null};
type NoteShape = {id: number; title: string; body: string; tags: string[]; updatedAt: string};
type NoteEdit = {title: string; body: string; tags: string[]};
type HabitShape = {id: number; doneToday: boolean; streak: number; days: {date: string; done: boolean}[]};

const stamp = (now: Date) => now.toISOString();

/** Mirrors the server: a task is completed on the day it is ticked, and cleared when reopened. */
export function editedTask<T extends TaskShape>(task: T, edit: TaskEdit, date: string, now = new Date()): T {
  const completedDate = edit.status === 'done' ? (task.completedDate ?? date) : null;
  return {...task, ...edit, completedDate, updatedAt: stamp(now)};
}

export function toggledTask<T extends TaskShape>(task: T, next: 'done' | 'today' | 'upcoming', date: string, now = new Date()): T {
  return {...task, status: next, completedDate: next === 'done' ? date : null, updatedAt: stamp(now)};
}

export function editedNote<T extends NoteShape>(note: T, edit: NoteEdit, now = new Date()): T {
  return {...note, ...edit, updatedAt: stamp(now)};
}

/** Same rule as the server: count back from today if it is done, otherwise from yesterday. */
export function habitStreak(days: {date: string; done: boolean}[], today: string): number {
  const done = new Set(days.filter((day) => day.done).map((day) => day.date));
  const first = done.has(today) ? today : shiftDay(today, -1);
  let streak = 0;
  for (let day = first; done.has(day); day = shiftDay(day, -1)) streak += 1;
  return streak;
}

export function trackedHabit<T extends HabitShape>(habit: T, checkDate: string, done: boolean, today: string): T {
  const days = habit.days.map((day) => day.date === checkDate ? {...day, done} : day);
  const filled = days.some((day) => day.date === checkDate) ? days : [...days, {date: checkDate, done}].sort((a, b) => a.date < b.date ? -1 : 1);
  return {
    ...habit,
    days: filled,
    doneToday: checkDate === today ? done : habit.doneToday,
    streak: habitStreak(filled, today),
  };
}

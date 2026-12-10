import {shiftDay} from './time.ts';

// Structural input types keep this module free of runtime imports: the review
// maths can run under Node's type stripping and is pure to test.
type SessionLike = {kind: string; date: string; minutes: number};
type TaskLike = {status: string; completedDate: string | null};
type HabitLike = {days: {date: string; done: boolean}[]};

export const reviewDays = 7;
export const noteTitleLimit = 120;
export const noteBodyLimit = 12000;

export type WeeklySummary = {
  start: string;
  end: string;
  tasksDone: number;
  tasksOpen: number;
  habitsLogged: number;
  habitsTotal: number;
  focusMinutes: number;
  focusSessions: number;
};

/** ISO dates compare lexicographically, so the window check needs no parsing. */
export const inRange = (date: string, start: string, end: string) => date >= start && date <= end;

/**
 * Rolls up the same window that `weekStats` draws, plus the open-task and
 * habit-check-in counts the review note talks about. Nothing is stored here:
 * every number is derived from the data already in SQLite. Passing `start`
 * makes it a calendar week (up to `end`); omitting it keeps the rolling seven
 * days that the dashboard bars use.
 */
export function weeklySummary(data: {sessions: SessionLike[]; tasks: TaskLike[]; habits: HabitLike[]}, end: string, start?: string): WeeklySummary {
  const from = start ?? shiftDay(end, -(reviewDays - 1));
  const focus = data.sessions.filter((session) => session.kind === 'focus' && inRange(session.date, from, end));
  return {
    start: from,
    end,
    tasksDone: data.tasks.filter((task) => task.status === 'done' && task.completedDate !== null && inRange(task.completedDate, from, end)).length,
    tasksOpen: data.tasks.filter((task) => task.status !== 'done').length,
    habitsLogged: data.habits.reduce((sum, habit) => sum + habit.days.filter((day) => day.done && inRange(day.date, from, end)).length, 0),
    habitsTotal: data.habits.length,
    focusMinutes: focus.reduce((sum, session) => sum + session.minutes, 0),
    focusSessions: focus.length,
  };
}

export type ReviewNote = {title: string; body: string; tags: string[]};

/**
 * Builds a regular note payload: the user's words first, the week's numbers as
 * a trailing paragraph so the figures stay attached to the written review.
 */
export function reviewNote({title, text, summary, tags = []}: {title: string; text: string; summary: string; tags?: string[]}): ReviewNote {
  const body = [text.trim(), summary.trim()].filter(Boolean).join('\n\n');
  return {title: title.trim().slice(0, noteTitleLimit), body: body.slice(0, noteBodyLimit), tags};
}

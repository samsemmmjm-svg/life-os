import type {Session, Task} from './api';
import {translate, type Locale} from './i18n/index.ts';
import {shiftDay} from './time.ts';

export const weekLength = 7;

export type DayStat = {date: string; focusMinutes: number; focusSessions: number; breakMinutes: number; tasksDone: number};
export type TaskStat = {taskId: number | null; title: string; minutes: number; sessions: number};
export type WeekStats = {
  start: string;
  end: string;
  days: DayStat[];
  focusMinutes: number;
  focusSessions: number;
  breakMinutes: number;
  tasksDone: number;
  averageMinutes: number;
  bestDay: DayStat | null;
  unlinkedMinutes: number;
  tasks: TaskStat[];
};

/**
 * Aggregates seven days ending on `end` (inclusive), or the calendar week that
 * starts on `start`, from the rows already stored in SQLite, so the summary
 * never drifts from the data.
 */
export function weekStats(sessions: Session[], tasks: Task[], end: string, locale: Locale, start?: string): WeekStats {
  const from = start ?? shiftDay(end, -(weekLength - 1));
  const days: DayStat[] = Array.from({length: weekLength}, (_, index) => ({
    date: shiftDay(from, index), focusMinutes: 0, focusSessions: 0, breakMinutes: 0, tasksDone: 0,
  }));
  const byDate = new Map(days.map((day) => [day.date, day]));

  for (const session of sessions) {
    const day = byDate.get(session.date);
    if (!day) continue;
    if (session.kind === 'focus') {
      day.focusMinutes += session.minutes;
      day.focusSessions += 1;
    } else {
      day.breakMinutes += session.minutes;
    }
  }

  for (const task of tasks) {
    if (task.status !== 'done' || !task.completedDate) continue;
    const day = byDate.get(task.completedDate);
    if (day) day.tasksDone += 1;
  }

  const titles = new Map(tasks.map(({id, title}) => [id, title]));
  const perTask = new Map<number | null, TaskStat>();
  let unlinkedMinutes = 0;
  for (const session of sessions) {
    if (session.kind !== 'focus' || !byDate.has(session.date)) continue;
    if (session.taskId === null) {
      unlinkedMinutes += session.minutes;
      continue;
    }
    const entry = perTask.get(session.taskId) ?? {
      taskId: session.taskId, title: titles.get(session.taskId) ?? translate(locale, 'focus.deletedTask'), minutes: 0, sessions: 0,
    };
    entry.minutes += session.minutes;
    entry.sessions += 1;
    perTask.set(session.taskId, entry);
  }

  const focusMinutes = days.reduce((sum, day) => sum + day.focusMinutes, 0);
  const focusSessions = days.reduce((sum, day) => sum + day.focusSessions, 0);
  const bestDay = days.reduce<DayStat | null>((best, day) => day.focusMinutes > (best?.focusMinutes ?? 0) ? day : best, null);

  // With a calendar week the average is over the days that actually happened.
  const elapsed = Math.min(weekLength, Math.max(1, Math.round((new Date(`${end}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86_400_000) + 1));
  return {
    start: from,
    end,
    days,
    focusMinutes,
    focusSessions,
    breakMinutes: days.reduce((sum, day) => sum + day.breakMinutes, 0),
    tasksDone: days.reduce((sum, day) => sum + day.tasksDone, 0),
    averageMinutes: Math.round(focusMinutes / (start ? elapsed : weekLength)),
    bestDay,
    unlinkedMinutes,
    tasks: [...perTask.values()].sort((a, b) => b.minutes - a.minutes || b.sessions - a.sessions),
  };
}

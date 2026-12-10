// Pure search and quick-filter logic for the task board. Kept free of React so
// `node --test` can import it directly (see test/task-filter.test.mjs).
import type {Task} from './api';
import type {Key, Locale} from './i18n/index.ts';

export type QuickFilter = 'all' | 'high' | 'overdue' | 'today';

export const quickFilters: readonly QuickFilter[] = ['all', 'high', 'overdue', 'today'];

export const quickFilterKeys: Record<QuickFilter, Key> = {
  all: 'tasks.filterAll',
  high: 'tasks.filterHigh',
  overdue: 'tasks.filterOverdue',
  today: 'tasks.filterToday',
};

export type FilterInput = {query?: string; quick?: QuickFilter};

/** Same rules as the notes search: compatible forms, case and Arabic marks ignored. */
export const normalize = (value: string, locale: Locale): string =>
  value.trim().normalize('NFKC').toLocaleLowerCase(locale).replace(/[ً-ٰـ]/g, '');

/** Matches the title and the details, so a task is findable by its next step too. */
export const matchesQuery = (task: Pick<Task, 'title' | 'details'>, needle: string, locale: Locale): boolean => {
  if (!needle) return true;
  return normalize(`${task.title} ${task.details}`, locale).includes(needle);
};

/** Overdue means "still open and its due date already passed". */
export const isOverdue = (task: Pick<Task, 'status' | 'dueDate'>, today: string): boolean =>
  task.status !== 'done' && task.dueDate !== null && task.dueDate < today;

export const isDueToday = (task: Pick<Task, 'dueDate'>, today: string): boolean =>
  task.dueDate !== null && task.dueDate === today;

export function matchesQuick(task: Task, quick: QuickFilter, today: string): boolean {
  if (quick === 'high') return task.priority === 'high';
  if (quick === 'overdue') return isOverdue(task, today);
  if (quick === 'today') return isDueToday(task, today);
  return true;
}

export const hasActiveFilters = ({query, quick}: FilterInput): boolean =>
  Boolean(query?.trim()) || Boolean(quick && quick !== 'all');

/**
 * Applies the active board tab, the quick filter and the search text.
 * Sorting stays with the caller so the board keeps its priority order.
 */
export function filterTasks<T extends Task>(tasks: T[], {status, query, quick = 'all', today, locale}: {
  status: Task['status'];
  today: string;
  locale: Locale;
} & FilterInput): T[] {
  const needle = normalize(query ?? '', locale);
  return tasks.filter((task) =>
    task.status === status && matchesQuick(task, quick, today) && matchesQuery(task, needle, locale));
}

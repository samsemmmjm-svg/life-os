// Pure helpers for user feedback so wording and error mapping stay consistent
// and testable without a DOM (see test/feedback.test.mjs).
import {translate, type Key, type Locale} from './i18n/index.ts';

export type NoticeTone = 'success' | 'error';
export type NoticeAction = {label: string; run: () => void};
export type Notice = {id: string; tone: NoticeTone; text: string; action?: NoticeAction};

export const noticeLimit = 2;

/** Newest first, de-duplicated by id, capped so phones never stack notices. */
export function addNotice(list: Notice[], notice: Notice): Notice[] {
  return [notice, ...list.filter((item) => item.id !== notice.id)].slice(0, noticeLimit);
}

export const dropNotice = (list: Notice[], id: string): Notice[] => list.filter((item) => item.id !== id);

export const retryText = (seconds: number, locale: Locale): string =>
  translate(locale, 'error.retryAfter', {seconds: new Intl.NumberFormat(locale).format(Math.max(1, Math.ceil(seconds)))});

type Failure = {message?: unknown; status?: unknown; retryAfter?: unknown};

/**
 * Server messages arrive already localised (the API answers in the UI language),
 * so they win. The fallback covers client-side failures such as a dead server.
 */
export function errorText(error: unknown, fallback: Key, locale: Locale): string {
  const failure = (error ?? {}) as Failure;
  const message = typeof failure.message === 'string' ? failure.message.trim() : '';
  if (message) return message;
  if (failure.status === 429) {
    const seconds = Number(failure.retryAfter);
    return Number.isFinite(seconds) && seconds > 0 ? retryText(seconds, locale) : translate(locale, 'error.tooMany');
  }
  return translate(locale, fallback);
}

export type Entity = 'task' | 'note' | 'habit' | 'session' | 'settings';
export type Action = 'created' | 'updated' | 'deleted';

const savedKeys: Record<Entity, Record<Action, Key>> = {
  task: {'created': 'saved.task.created', 'updated': 'saved.task.updated', 'deleted': 'saved.task.deleted'},
  note: {'created': 'saved.note.created', 'updated': 'saved.note.updated', 'deleted': 'saved.note.deleted'},
  habit: {'created': 'saved.habit.created', 'updated': 'saved.habit.updated', 'deleted': 'saved.habit.deleted'},
  session: {'created': 'saved.session.created', 'updated': 'saved.session.updated', 'deleted': 'saved.session.deleted'},
  settings: {'created': 'saved.settings.updated', 'updated': 'saved.settings.updated', 'deleted': 'saved.settings.updated'},
};

export const savedText = (entity: Entity, action: Action, locale: Locale): string =>
  translate(locale, savedKeys[entity][action]);

export const taskToggleText = (completed: boolean, locale: Locale): string =>
  translate(locale, completed ? 'toggle.task.done' : 'toggle.task.reopened');

export const habitToggleText = (done: boolean, locale: Locale): string =>
  translate(locale, done ? 'toggle.habit.done' : 'toggle.habit.undone');

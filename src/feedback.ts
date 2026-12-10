// Pure helpers for user feedback so wording and error mapping stay consistent
// and testable without a DOM (see test/feedback.test.mjs).
export type NoticeTone = 'success' | 'error';
export type Notice = {id: string; tone: NoticeTone; text: string};

const numbers = new Intl.NumberFormat('ar');

export const noticeLimit = 2;

/** Newest first, de-duplicated by id, capped so phones never stack notices. */
export function addNotice(list: Notice[], notice: Notice): Notice[] {
  return [notice, ...list.filter((item) => item.id !== notice.id)].slice(0, noticeLimit);
}

export const dropNotice = (list: Notice[], id: string): Notice[] => list.filter((item) => item.id !== id);

export const retryText = (seconds: number): string =>
  `محاولات كثيرة. أعد المحاولة بعد ${numbers.format(Math.max(1, Math.ceil(seconds)))} ثانية.`;

type Failure = {message?: unknown; status?: unknown; retryAfter?: unknown};

/** Keeps server wording, but turns throttling into an actionable wait time. */
export function errorText(error: unknown, fallback = 'تعذّر إتمام الطلب. حاول مرة أخرى.'): string {
  const failure = (error ?? {}) as Failure;
  if (failure.status === 429) {
    const seconds = Number(failure.retryAfter);
    return Number.isFinite(seconds) && seconds > 0 ? retryText(seconds) : 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.';
  }
  return typeof failure.message === 'string' && failure.message.trim() ? failure.message : fallback;
}

export type Entity = 'task' | 'note' | 'habit' | 'session' | 'settings';
const names: Record<Entity, string> = {task: 'المهمة', note: 'الملاحظة', habit: 'العادة', session: 'الجلسة', settings: 'الإعدادات'};

export function savedText(entity: Entity, action: 'created' | 'updated' | 'deleted'): string {
  if (entity === 'settings') return 'حُفظت الإعدادات.';
  if (entity === 'session') return action === 'deleted' ? 'حُذفت الجلسة.' : 'حُفظت الجلسة.';
  if (action === 'created') return `أُضيفت ${names[entity]}.`;
  if (action === 'deleted') return `حُذفت ${names[entity]}.`;
  return `حُدّثت ${names[entity]}.`;
}

export const taskToggleText = (completed: boolean): string =>
  completed ? 'أُنجزت المهمة.' : 'أُعيدت المهمة إلى قائمتها.';

export const habitToggleText = (done: boolean): string =>
  done ? 'سُجّلت العادة لليوم.' : 'أُلغي تسجيل العادة.';

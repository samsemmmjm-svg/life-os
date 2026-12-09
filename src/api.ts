export type Status = 'today' | 'upcoming' | 'done';
export type Priority = 'low' | 'medium' | 'high';
export type TaskInput = {title: string; details: string; status: Status; priority: Priority; dueDate: string | null};
export type Task = TaskInput & {id: number; createdAt: string; updatedAt: string; completedDate: string | null};
export type NoteInput = {title: string; body: string; tags: string[]};
export type Note = NoteInput & {id: number; createdAt: string; updatedAt: string};
export type HabitInput = {name: string; description: string};
export type Habit = HabitInput & {id: number; createdAt: string; updatedAt: string; doneToday: boolean; streak: number; days: {date: string; done: boolean}[]};
export type SessionKind = 'focus' | 'break';
export type Session = {id: string; kind: SessionKind; minutes: number; date: string; endedAt: string; label: string};
export type TimerSettings = {focusMinutes: number; breakMinutes: number};
export type Data = {tasks: Task[]; notes: Note[]; habits: Habit[]; sessions: Session[]; timerSettings: TimerSettings};

export class ApiError extends Error {
  constructor(message: string, readonly status = 0) { super(message); }
}

export async function api<T>(path: string, method = 'GET', body?: object, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method, signal, cache: 'no-store',
      ...(body ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('الخادم المحلي لا يستجيب. شغّله ثم حاول مرة أخرى.');
  }
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new ApiError(result?.error || 'تعذّر إتمام الطلب.', response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const listFor = (path: string, date: string) => `${path}?date=${encodeURIComponent(date)}`;
export const putRow = <T extends {id: number | string}>(rows: T[], row: T): T[] => rows.some(({id}) => id === row.id) ? rows.map((old) => old.id === row.id ? row : old) : [row, ...rows];
export const statuses: Record<Status, string> = {today: 'اليوم', upcoming: 'قريبًا', done: 'مكتمل'};
export const priorities: Record<Priority, string> = {low: 'منخفضة', medium: 'متوسطة', high: 'عالية'};
export const kindName: Record<SessionKind, string> = {focus: 'تركيز', break: 'استراحة'};
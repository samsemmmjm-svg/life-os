import {getLocale, t, translate as translateKey} from './i18n/index';
import type {Locale} from './i18n/index';

export type Status = 'today' | 'upcoming' | 'done';
export type Priority = 'low' | 'medium' | 'high';
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type TaskInput = {title: string; details: string; status: Status; priority: Priority; dueDate: string | null; recurrence?: Recurrence};
export type Task = TaskInput & {id: number; createdAt: string; updatedAt: string; completedDate: string | null; recurrence: Recurrence; seriesId: number | null};
export type NoteInput = {title: string; body: string; tags: string[]};
export type Note = NoteInput & {id: number; createdAt: string; updatedAt: string};
export type HabitInput = {name: string; description: string};
export type Habit = HabitInput & {id: number; createdAt: string; updatedAt: string; doneToday: boolean; streak: number; days: {date: string; done: boolean}[]};
export type SessionKind = 'focus' | 'break';
export type Session = {id: string; kind: SessionKind; minutes: number; date: string; endedAt: string; label: string; taskId: number | null};
export type TimerSettings = {focusMinutes: number; breakMinutes: number};
export type Data = {tasks: Task[]; notes: Note[]; habits: Habit[]; sessions: Session[]; timerSettings: TimerSettings};
export type AuthStatus = {protected: boolean; authenticated: boolean; weakPasscode?: boolean};
export type BackupCounts = {tasks: number; notes: number; habits: number; sessions: number};
export type Backup = {name: string; kind: 'daily' | 'pre-restore'; date: string; size: number; createdAt: string; counts: BackupCounts | null};
export type BackupLimits = {daily: number; safety: number};
export type RestoreResult = {restored: boolean; safetyCopy: string; version: number; backup: Backup | null};

const AUTH_TOKEN_KEY = 'life_os_auth_token';

export function getAuthToken(): string {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token: string): void {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function clearAuthToken(): void {
  setAuthToken('');
}

export class ApiError extends Error {
  constructor(message: string, readonly status = 0, readonly retryAfter = 0) { super(message); }
}

export async function api<T>(path: string, method = 'GET', body?: object, signal?: AbortSignal): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Accept-Language': getLocale(),
    ...(body ? {'Content-Type': 'application/json'} : {}),
    ...(token ? {Authorization: `Bearer ${token}`} : {}),
  };

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
      cache: 'no-store',
      ...(Object.keys(headers).length ? {headers} : {}),
      ...(body ? {body: JSON.stringify(body)} : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(t('error.network'));
  }
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') {
      clearAuthToken();
    }
    const result = await response.json().catch(() => null);
    const retryAfter = Number(response.headers.get('Retry-After') ?? '');
    throw new ApiError(
      result?.error || t('error.generic'),
      response.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 0,
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const authStatus = (signal?: AbortSignal) => api<AuthStatus>('/auth/status', 'GET', undefined, signal);

export async function loginWithPasscode(passcode: string): Promise<void> {
  const result = await api<{authenticated: boolean; token: string}>('/auth/login', 'POST', {passcode});
  if (result?.token) setAuthToken(result.token);
}

export async function changePasscode(current: string, next: string): Promise<void> {
  await api<{changed: boolean}>('/auth/passcode', 'POST', {current, next});
}

export async function logoutSession(): Promise<void> {
  await api<{authenticated: boolean}>('/auth/logout', 'POST').catch(() => undefined);
  clearAuthToken();
}

export const getBackups = (signal?: AbortSignal) => api<Backup[]>('/backups', 'GET', undefined, signal);
export const createBackup = () => api<{created: boolean; backup: Backup | null}>('/backups', 'POST', {});
export const getBackupLimits = (signal?: AbortSignal) => api<BackupLimits>('/backups/limits', 'GET', undefined, signal);
export const restoreBackup = (name: string) =>
  api<RestoreResult>(`/backups/${encodeURIComponent(name)}/restore`, 'POST', {});

export const listFor = (path: string, date: string) => `${path}?date=${encodeURIComponent(date)}`;
export const putRow = <T extends {id: number | string}>(rows: T[], row: T): T[] => rows.some(({id}) => id === row.id) ? rows.map((old) => old.id === row.id ? row : old) : [row, ...rows];
export const statuses = (locale: Locale): Record<Status, string> => ({today: translateKey(locale, 'status.today'), upcoming: translateKey(locale, 'status.upcoming'), done: translateKey(locale, 'status.done')});
export const recurrences: Recurrence[] = ['none', 'daily', 'weekly', 'monthly'];
export const recurrenceLabels = (locale: Locale): Record<Recurrence, string> => ({none: translateKey(locale, 'recurrence.none'), daily: translateKey(locale, 'recurrence.daily'), weekly: translateKey(locale, 'recurrence.weekly'), monthly: translateKey(locale, 'recurrence.monthly')});
export const priorities = (locale: Locale): Record<Priority, string> => ({low: translateKey(locale, 'priority.low'), medium: translateKey(locale, 'priority.medium'), high: translateKey(locale, 'priority.high')});
export const kindName = (locale: Locale): Record<SessionKind, string> => ({focus: translateKey(locale, 'kind.focus'), break: translateKey(locale, 'kind.break')});

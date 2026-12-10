import {useCallback, useEffect, useRef, useState} from 'react';
import {api, ApiError, kindName, type Session, type SessionKind} from './api';
import type {Key} from './i18n';
import {dayKey} from './time';
import {deadlineFrom, isDue, remainingAt, tickMs} from './timerClock';

const timerKey = 'masar.timer.v1';
const queueKey = 'masar.sessions.pending.v1';
const attemptsKey = 'masar.sessions.attempts.v1';
const maxAttempts = 5;
let audio: AudioContext | undefined;

type State = {kind: SessionKind; minutes: number; remaining: number; deadline: number | null; id: string | null; taskId: number | null};
const read = <T,>(key: string, otherwise: T): T => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? otherwise; } catch { return otherwise; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing can block storage. */ } };
const blank = (kind: SessionKind, minutes: number, taskId: number | null = null): State => ({kind, minutes, remaining: minutes * 60_000, deadline: null, id: null, taskId});
const taskLink = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
const validKind = (kind: unknown): kind is SessionKind => kind === 'focus' || kind === 'break';
const validMinutes = (minutes: number, kind: SessionKind) => Number.isInteger(minutes) && minutes >= 1 && minutes <= (kind === 'focus' ? 180 : 60);
const load = (): State => {
  const old = read<Partial<State> | null>(timerKey, null);
  if (old && validKind(old.kind) && typeof old.minutes === 'number' && validMinutes(old.minutes, old.kind) && typeof old.remaining === 'number' && old.remaining >= 0 && old.remaining <= old.minutes * 60_000 && (old.deadline === null || (typeof old.deadline === 'number' && Number.isFinite(old.deadline) && typeof old.id === 'string')) && (old.id === null || typeof old.id === 'string')) return {...(old as State), taskId: taskLink(old.taskId)};
  return blank('focus', 25);
};
function unlockSound() {
  try { audio ??= new AudioContext(); void audio.resume().catch(() => undefined); } catch { /* The visual alert still works. */ }
}
function chime() {
  if (audio?.state !== 'running') return;
  for (const [index, pitch] of [587.33, 739.99, 880].entries()) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const begin = audio.currentTime + index * .16;
    oscillator.type = 'sine'; oscillator.frequency.value = pitch;
    gain.gain.setValueAtTime(.0001, begin);
    gain.gain.exponentialRampToValueAtTime(.15, begin + .04);
    gain.gain.exponentialRampToValueAtTime(.0001, begin + .52);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(begin); oscillator.stop(begin + .56);
  }
}

export function usePomodoro(onSaved: (session: Session) => void) {
  const [state, setState] = useState<State>(load);
  const [now, setNow] = useState(Date.now);
  const [pending, setPending] = useState(() => read<Session[]>(queueKey, []));
  const [saveError, setSaveError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [alert, setAlert] = useState<Key | ''>('');
  const [stuckId, setStuckId] = useState<string | null>(null);
  const attempts = useRef<Record<string, {count: number; permanent: boolean}>>(read(attemptsKey, {}));
  const remember = useCallback((next: State) => { write(timerKey, next); setState(next); }, []);
  const entry = pending[0];
  const rememberAttempts = useCallback((next: Record<string, {count: number; permanent: boolean}>) => {
    attempts.current = next;
    write(attemptsKey, next);
  }, []);
  useEffect(() => {
    if (!entry) return;
    const controller = new AbortController();
    let timer: number | undefined;
    api<Session>('/sessions', 'POST', entry, controller.signal).then((saved) => {
      if (controller.signal.aborted) return;
      onSaved(saved); setSaveError(false); setStuckId(null);
      if (attempts.current[entry.id]) {
        const next = {...attempts.current};
        delete next[entry.id];
        rememberAttempts(next);
      }
      setPending((items) => {const next = items.filter(({id}) => id !== entry.id); write(queueKey, next); return next;});
    }).catch((error) => {
      if (controller.signal.aborted) return;
      // 4xx (except throttling) will never succeed on retry, so stop after the first attempt.
      const permanent = error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 429;
      const count = (attempts.current[entry.id]?.count ?? 0) + 1;
      rememberAttempts({...attempts.current, [entry.id]: {count, permanent}});
      setSaveError(true);
      if (permanent || count >= maxAttempts) setStuckId(entry.id);
      else timer = window.setTimeout(() => setRetry((value) => value + 1), Math.min(30_000, 1_500 * 2 ** (count - 1)));
    });
    return () => {controller.abort(); if (timer) window.clearTimeout(timer);};
  }, [entry, onSaved, rememberAttempts, retry]);
  useEffect(() => {
    const wake = () => {setNow(Date.now()); if (navigator.onLine) setRetry((value) => value + 1);};
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake);};
  }, []);
  useEffect(() => {
    if (state.deadline === null) return;
    const tick = () => setNow(Date.now());
    // The clock shows whole seconds and the dial is smoothed by CSS, so a
    // second per tick is enough — and four times less work than 250 ms.
    const interval = window.setInterval(tick, tickMs);
    return () => window.clearInterval(interval);
  }, [state.deadline]);
  useEffect(() => {
    if (!state.id || !isDue(state, now)) return;
    const ended = new Date(state.deadline);
    const session: Session = {id: state.id, kind: state.kind, minutes: state.minutes, date: dayKey(ended), endedAt: ended.toISOString(), label: '', taskId: state.taskId};
    setPending((items) => {
      const next = items.some(({id}) => id === session.id) ? items : [...items, session];
      write(queueKey, next); return next;
    });
    remember({...state, remaining: 0, deadline: null, id: null});
    setAlert(state.kind === 'focus' ? 'focus.alertFocus' : 'focus.alertBreak');
    if (now - ended.getTime() < 20_000) chime();
  }, [now, remember, state]);
  const remaining = remainingAt(state, now);
  return {
    state, remaining, running: state.deadline !== null, alert, pendingCount: pending.length, saveError,
    stuck: entry !== undefined && stuckId === entry.id,
    clearAlert: () => setAlert(''),
    retry() {
      if (entry) {
        const next = {...attempts.current};
        delete next[entry.id];
        rememberAttempts(next);
      }
      setStuckId(null); setSaveError(false);
      setRetry((value) => value + 1);
    },
    discard() {
      if (!entry) return;
      const next = {...attempts.current};
      delete next[entry.id];
      rememberAttempts(next);
      setStuckId(null); setSaveError(false);
      setPending((items) => {const remaining = items.filter(({id}) => id !== entry.id); write(queueKey, remaining); return remaining;});
    },
    start(minutes: number) {
      if (state.deadline !== null) return;
      unlockSound(); setAlert('');
      const active = state.id && state.remaining > 0 ? state : blank(state.kind, minutes, state.taskId);
      const now = Date.now(); setNow(now);
      const id = active.id ?? (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `session-${now}-${Math.random().toString(36).slice(2)}`);
      remember({...active, id, deadline: deadlineFrom(active.remaining, now)});
    },
    pause() {
      if (state.deadline === null) return;
      const left = remainingAt(state, Date.now());
      if (left <= 0) {setNow(Date.now()); return;}
      remember({...state, remaining: left, deadline: null});
    },
    reset(kind: SessionKind, minutes: number) { setAlert(''); remember(blank(kind, minutes, state.taskId)); },
    linkTask(taskId: number | null) {
      if (state.id !== null) return;
      remember({...state, taskId});
    },
  };
}
export type Timer = ReturnType<typeof usePomodoro>;

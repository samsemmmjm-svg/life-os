/**
 * The clock arithmetic behind the pomodoro, kept free of React and storage so
 * `node --test` can check it directly: how often to tick, what is left, and
 * when a session is actually due.
 */

/** One tick per second: the clock shows seconds, and the dial is smoothed by CSS. */
export const tickMs = 1_000;

export type ClockState = {deadline: number | null; remaining: number};

/**
 * A running timer counts down to its deadline; a paused one keeps its
 * remainder untouched, so paused time never eats into the session.
 */
export function remainingAt(state: ClockState, now: number): number {
  if (state.deadline === null) return Math.max(0, state.remaining);
  return Math.max(0, state.deadline - now);
}

/** Due means the deadline has passed. A paused timer has no deadline, so it is never due. */
export function isDue(state: ClockState, now: number): state is ClockState & {deadline: number} {
  return state.deadline !== null && now >= state.deadline;
}

/** Starting or resuming rebuilds the deadline from what is left, never from the clock start. */
export function deadlineFrom(remaining: number, now: number): number {
  return now + Math.max(0, remaining);
}

// Splash policy: once per app open, never for people who ask for less motion.
// Pure helpers so the rules are unit-tested without a DOM (test/splash.test.mjs).
import {prefersReducedMotion} from './motion.ts';

export {prefersReducedMotion};
/** The splash is decorative: it leaves as soon as the day is ready, and never lingers. */
export const splashMin = 650;
export const splashMax = 1_300;
export const splashFadeOut = 260;
/** Kept for compatibility with older callers and tests. */
export const splashDuration = splashMax;

/**
 * True once the overlay should start fading: immediately after the minimum when
 * the app is ready, or at the hard limit when it is not (a stuck network must
 * never hide the screen).
 */
export function shouldStopSplash({elapsed, ready}: {elapsed: number; ready: boolean}): boolean {
  if (!Number.isFinite(elapsed) || elapsed < 0) return false;
  return ready ? elapsed >= splashMin : elapsed >= splashMax;
}

export type SplashState = {shown: boolean; reducedMotion: boolean};

export const shouldPlaySplash = ({shown, reducedMotion}: SplashState): boolean => !shown && !reducedMotion;

// Module scope, not component state: React re-renders must never replay it.
let played = false;

/** Returns true at most once per page load (= once per app open). */
export function requestSplash(): boolean {
  const play = shouldPlaySplash({shown: played, reducedMotion: prefersReducedMotion()});
  played = true;
  return play;
}

/** Test hook: forget that the splash already ran. */
export const resetSplash = (): void => {
  played = false;
};

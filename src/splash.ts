// Splash policy: once per app open, never for people who ask for less motion.
// Pure helpers so the rules are unit-tested without a DOM (test/splash.test.mjs).
export const splashDuration = 1_800;
export const splashFadeOut = 360;

export type SplashState = {shown: boolean; reducedMotion: boolean};

export const shouldPlaySplash = ({shown, reducedMotion}: SplashState): boolean => !shown && !reducedMotion;

export const prefersReducedMotion = (): boolean => {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  } catch {
    return false;
  }
};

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

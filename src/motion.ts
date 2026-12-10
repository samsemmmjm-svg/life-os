// Shared motion policy: short, cheap and opt-out.
export const prefersReducedMotion = (): boolean => {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const played = new Set<string>();

/** True only the first time it is asked per page load, so entrances never replay. */
export function playOnce(key: string): boolean {
  if (played.has(key)) return false;
  played.add(key);
  return true;
}

/** Test hook: forget every one-off animation. */
export const resetMotion = () => played.clear();

export type NavShift = 'start' | 'end' | 'none';

/** Which way the next page should slide in, so moving forward feels forward. */
export function navShift(from: string, to: string, order: readonly string[]): NavShift {
  const before = order.indexOf(from);
  const after = order.indexOf(to);
  if (before < 0 || after < 0 || before === after) return 'none';
  return after > before ? 'end' : 'start';
}

/** Entrance delay for the nth card: quick, and capped so long pages never crawl. */
export const staggerDelay = (index: number, step = 45, cap = 5): number =>
  Math.min(Math.max(Math.round(index), 0), cap) * step;

/** Streaks celebrate every seventh day — rare enough to stay special. */
export const isStreakMilestone = (streak: number): boolean =>
  Number.isFinite(streak) && streak > 0 && streak % 7 === 0;

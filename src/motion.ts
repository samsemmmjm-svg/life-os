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

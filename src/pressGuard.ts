/**
 * One press at a time. A second tap before the first one settles is ignored;
 * once it settles, the button works again — so a double tap cannot send two
 * requests, and a later attempt is never blocked.
 */
export type PressGuard = {
  /** True only for the first press of a burst; false while one is still held. */
  hold(): boolean;
  release(): void;
  readonly held: boolean;
};

export function pressGuard(): PressGuard {
  let held = false;
  return {
    hold() {
      if (held) return false;
      held = true;
      return true;
    },
    release() {
      held = false;
    },
    get held() {
      return held;
    },
  };
}

// Notices that the game loop has stopped, so the page can say so.
//
// Phaser's RequestAnimationFrame schedules the *next* frame only after the
// current callback returns, so a single throw inside `game.step` — a scene's
// `create`, a tween callback, a synchronous pointer handler — stops rendering
// and input permanently. The canvas keeps the last picture that finished
// rendering, which is the *previous* scene, so the player is left tapping a
// screen that looks fine and answers nothing. Nothing inside the game can
// report that: the game is what stopped.
//
// Pure and clock-injected like the rest of core/, so every rule below is a
// test rather than a stopwatch: see `src/__tests__/loopWatchdog.test.ts`.

export interface LoopWatchdog {
  /** Call from the game loop. Any frame at all means the loop is alive. */
  step(at: number): void;
  /**
   * Call from a timer the loop does not drive. True exactly once, on the
   * check that first finds the loop stopped.
   *
   * `shouldBeRunning` is the caller's answer to "is the loop even supposed to
   * be producing frames right now?" — a paused or hidden game owes us nothing,
   * and silence from one is not evidence of anything.
   */
  check(at: number, shouldBeRunning: boolean): boolean;
}

/**
 * `stalledAfterMs` is the gap that counts as death rather than a slow frame.
 * It only has to clear the worst legitimate hitch — a long GC pause, a stalled
 * main thread — because a loop that is actually dead never comes back, so
 * waiting longer costs nothing but the delay before the player is told.
 *
 * It doubles as the bound on the gap between two *checks*: the caller polls far
 * more often than this, so a longer gap means the timer missed ticks, and
 * whatever stopped the timer stopped the frames too. See the `lastCheck` branch.
 */
export function createLoopWatchdog(stalledAfterMs: number): LoopWatchdog {
  /** When the loop was last known to be alive; null until the first check. */
  let lastActivity: number | null = null;
  /** When this was last asked; null until the first check. */
  let lastCheck: number | null = null;
  let reported = false;
  let rearm = false;

  return {
    step(at) {
      lastActivity = at;
    },

    check(at, shouldBeRunning) {
      const sinceCheck = lastCheck === null ? 0 : at - lastCheck;
      lastCheck = at;

      // Nothing is owed while the loop is not supposed to run — a hidden tab
      // (Phaser pauses there, and the browser stops rAF anyway) or a game
      // paused on purpose. Keep the clock fresh so the pause is not later
      // mistaken for a stall.
      if (!shouldBeRunning) {
        rearm = true;
        lastActivity = at;
        return false;
      }

      // The checks themselves went quiet, so the page did too: a sleeping
      // device, a debugger paused on a breakpoint, a main thread blocked long
      // enough to stall rAF as well. Frames stopped because everything did,
      // which is not a dead loop — and none of it changes `visibilityState`.
      if (sinceCheck > stalledAfterMs) {
        rearm = true;
      }

      // First check back from either. Judging now would read the whole gap as
      // a stall; re-arm from here and let the next check judge a loop that has
      // had time to resume.
      if (rearm) {
        rearm = false;
        lastActivity = at;
        return false;
      }

      if (lastActivity === null) {
        lastActivity = at;
        return false;
      }

      // Latched: the notice is mounted on the report, and a dead loop stays
      // dead, so every later check would only stack another copy of it.
      if (reported) return false;
      if (at - lastActivity <= stalledAfterMs) return false;

      reported = true;
      return true;
    },
  };
}

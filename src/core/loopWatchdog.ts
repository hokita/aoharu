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
  /** Call from the game loop. Any step at all means the loop is alive. */
  step(at: number): void;
  /**
   * Call from a timer the loop does not drive. True exactly once, on the
   * check that first finds the loop stopped.
   */
  check(at: number, visible: boolean): boolean;
}

/**
 * `stalledAfterMs` is the gap that counts as death rather than a slow frame.
 * It only has to clear the worst legitimate hitch (a long GC pause, a stalled
 * main thread) — a loop that is actually dead never comes back, so waiting
 * longer costs nothing but the delay before the player is told.
 */
export function createLoopWatchdog(stalledAfterMs: number): LoopWatchdog {
  /** When the loop was last known to be alive; null until the first check. */
  let lastActivity: number | null = null;
  let reported = false;
  let wasHidden = false;

  return {
    step(at) {
      lastActivity = at;
    },

    check(at, visible) {
      // A hidden tab is not a broken one: Phaser pauses its own loop there, so
      // the gap that opens up says nothing about whether the game is alive.
      if (!visible) {
        wasHidden = true;
        lastActivity = at;
        return false;
      }

      // First check after coming back. The pause's gap is not a stall, and it
      // is not bounded by the check interval either — Chrome throttles a hidden
      // tab's timers, so the last hidden check can be minutes old. Re-arm from
      // now and let the *next* check judge a loop that has had time to resume.
      if (wasHidden) {
        wasHidden = false;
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

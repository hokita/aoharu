import { describe, expect, it } from 'vitest';

import { createLoopWatchdog } from '../core/loopWatchdog';

/** Long enough that no real frame gap reaches it, short enough to notice. */
const STALLED_AFTER_MS = 3000;

describe('createLoopWatchdog', () => {
  it('stays quiet while the loop keeps stepping', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.check(0, true);

    for (let at = 16; at <= 10_000; at += 16) {
      watchdog.step(at);
      expect(watchdog.check(at, true)).toBe(false);
    }
  });

  // The failure this exists for: a throw inside `game.step` means Phaser never
  // schedules the next frame, so the canvas keeps its last picture and every
  // tap is dead. Nothing in the game can notice that — the game is what stopped.
  it('reports a stall once no step has arrived for longer than the threshold', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);

    expect(watchdog.check(1000 + STALLED_AFTER_MS, true)).toBe(false);
    expect(watchdog.check(1001 + STALLED_AFTER_MS, true)).toBe(true);
  });

  // The notice is mounted on the report, so a second one would stack another
  // copy over the first for as long as the tab is left open.
  it('reports a stall once, not on every check after it', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);

    expect(watchdog.check(1001 + STALLED_AFTER_MS, true)).toBe(true);
    expect(watchdog.check(9000 + STALLED_AFTER_MS, true)).toBe(false);
  });

  // Phaser pauses its own loop when the page is hidden, so a backgrounded tab
  // looks exactly like a dead one from in here. Telling a player their game
  // broke because they answered a message is worse than saying nothing.
  it('stays quiet while the page is hidden', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);

    expect(watchdog.check(1000 + 10 * STALLED_AFTER_MS, false)).toBe(false);
  });

  it('gives the loop a fresh clock when the tab comes back', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);
    // Ten minutes backgrounded. Chrome throttles the checks themselves too, so
    // the gap between the last hidden check and the first visible one is not
    // bounded by the check interval — it cannot be read as a stall either.
    watchdog.check(300_000, false);
    watchdog.check(600_000, false);

    expect(watchdog.check(601_000, true)).toBe(false);
    // A loop that really is dead is still caught, just from the new baseline.
    expect(watchdog.check(601_001 + STALLED_AFTER_MS, true)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';

import { createLoopWatchdog } from '../core/loopWatchdog';

const STALLED_AFTER_MS = 3000;
const CHECK_EVERY_MS = 1000;

describe('createLoopWatchdog', () => {
  it('stays quiet while the loop keeps stepping', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.check(0, true);

    for (let at = 16; at <= 10_000; at += 16) {
      watchdog.step(at);
      expect(watchdog.check(at, true)).toBe(false);
    }
  });

  it('reports a stall once no step has arrived for longer than the threshold', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);

    expect(watchdog.check(1000 + STALLED_AFTER_MS, true)).toBe(false);
    expect(watchdog.check(1001 + STALLED_AFTER_MS, true)).toBe(true);
  });

  it('reports a stall once, not on every check after it', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);

    expect(watchdog.check(1001 + STALLED_AFTER_MS, true)).toBe(true);
    expect(watchdog.check(1001 + CHECK_EVERY_MS + STALLED_AFTER_MS, true)).toBe(false);
    expect(watchdog.check(1001 + 2 * CHECK_EVERY_MS + STALLED_AFTER_MS, true)).toBe(false);
  });

  it('stays quiet while the page is hidden', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);

    expect(watchdog.check(1000 + 10 * STALLED_AFTER_MS, false)).toBe(false);
  });

  it('gives the loop a fresh clock when the tab comes back', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);
    watchdog.check(300_000, false);
    watchdog.check(600_000, false);

    expect(watchdog.check(601_000, true)).toBe(false);
    expect(watchdog.check(602_000, true)).toBe(false);
    expect(watchdog.check(603_000, true)).toBe(false);
    expect(watchdog.check(601_001 + STALLED_AFTER_MS, true)).toBe(true);
  });

  it('re-arms when the checks themselves stopped, not just the frames', () => {
    const watchdog = createLoopWatchdog(STALLED_AFTER_MS);
    watchdog.step(1000);
    watchdog.check(2000, true);

    expect(watchdog.check(2000 + 10 * 60_000, true)).toBe(false);
    expect(watchdog.check(3000 + 10 * 60_000, true)).toBe(false);
    expect(watchdog.check(4000 + 10 * 60_000, true)).toBe(false);
    expect(watchdog.check(5001 + 10 * 60_000, true)).toBe(true);
  });
});

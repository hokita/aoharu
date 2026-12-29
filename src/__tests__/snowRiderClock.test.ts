import { describe, expect, it } from 'vitest';

import { initialRide } from '../core/snow/ride';
import { RIDER_CLOCK_START, tickRiderClock } from '../core/snow/riderClock';

const ride = initialRide(1);
const crashed = { ...ride, crashed: true };

describe('tickRiderClock', () => {
  it('counts time without steering while riding', () => {
    const once = tickRiderClock(RIDER_CLOCK_START, { phase: 'riding', ride, steer: 0 }, 16);
    const twice = tickRiderClock(once, { phase: 'riding', ride, steer: 0 }, 16);
    expect(twice.steerIdleMs).toBe(32);
  });

  it('resets the idle time on any steer', () => {
    const idle = { steerIdleMs: 900, crashMs: null };
    expect(tickRiderClock(idle, { phase: 'riding', ride, steer: -1 }, 16).steerIdleMs).toBe(0);
  });

  it('holds the idle time while paused', () => {
    const idle = { steerIdleMs: 900, crashMs: null };
    expect(tickRiderClock(idle, { phase: 'paused', ride, steer: 0 }, 16).steerIdleMs).toBe(900);
  });

  it('resets the idle time outside a run', () => {
    const idle = { steerIdleMs: 900, crashMs: null };
    expect(tickRiderClock(idle, { phase: 'title', ride, steer: 0 }, 16).steerIdleMs).toBe(0);
  });

  it('starts the crash clock at 0 on the crash frame and counts from there', () => {
    const first = tickRiderClock(
      RIDER_CLOCK_START,
      { phase: 'result', ride: crashed, steer: 0 },
      16,
    );
    expect(first.crashMs).toBe(0);
    expect(tickRiderClock(first, { phase: 'result', ride: crashed, steer: 0 }, 16).crashMs).toBe(
      16,
    );
  });

  it('clears the crash clock on a new run', () => {
    const after = { steerIdleMs: 0, crashMs: 2000 };
    expect(tickRiderClock(after, { phase: 'riding', ride, steer: 0 }, 16).crashMs).toBeNull();
  });
});

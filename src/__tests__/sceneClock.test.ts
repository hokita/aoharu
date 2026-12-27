import { describe, expect, it, vi } from 'vitest';

import { sceneClock } from '../ui/sceneClock';

function fakeTime() {
  const event = { remove: vi.fn() };
  return { now: 1200, event, delayedCall: vi.fn(() => event) };
}

describe('sceneClock', () => {
  it('reads the scene clock live', () => {
    const time = fakeTime();
    const clock = sceneClock(time);

    time.now = 3400;

    expect(clock.now()).toBe(3400);
  });

  it('schedules on the scene clock and cancels by removing the event', () => {
    const time = fakeTime();
    const run = vi.fn();

    const cancel = sceneClock(time).after(6000, run);
    cancel();

    expect(time.delayedCall).toHaveBeenCalledWith(6000, run);
    expect(time.event.remove).toHaveBeenCalledTimes(1);
  });
});

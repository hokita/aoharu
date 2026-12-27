import { vi } from 'vitest';

import type { Room } from '../../core/life/room';
import type { RoomBackend, SessionClock } from '../../net/roomSession';

export function fakeClock(start = 0) {
  let now = start;
  const timers: { at: number; run: () => void; cancelled: boolean }[] = [];

  const clock: SessionClock & { advance(ms: number): void; pending(): number } = {
    now: () => now,
    after(ms, run) {
      const timer = { at: now + ms, run, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
    advance(ms) {
      now += ms;
      for (const timer of timers) {
        if (timer.cancelled || timer.at > now) continue;
        timer.cancelled = true;
        timer.run();
      }
    },
    pending: () => timers.filter((timer) => !timer.cancelled).length,
  };
  return clock;
}

export function fakeBackend() {
  let push: (room: Room | null) => void = () => {};
  let fail: (error: Error) => void = () => {};
  const unsubscribe = vi.fn();

  const backend = {
    subscribe: vi.fn((onRoom: (room: Room | null) => void, onError: (error: Error) => void) => {
      push = onRoom;
      fail = onError;
      return unsubscribe;
    }),
    commit: vi.fn<RoomBackend['commit']>(() => new Promise<boolean>(() => {})),
    unsubscribe,
    push: (room: Room | null) => push(room),
    fail: (error: Error) => fail(error),
  };
  return backend;
}

export async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

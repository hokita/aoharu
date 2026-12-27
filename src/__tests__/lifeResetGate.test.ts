import { type HostedRoom, STALE_ROOM_MS } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import { gatedHittable, resetShown } from '../ui/life/resetGate';
import { hostedRoom } from './support/fakeRoomBackend';
import { liveState, lobbyWith, playing } from './support/roomFixtures';

const lobby = (): HostedRoom => hostedRoom(lobbyWith([0, 'a', 'あか']), { updatedAt: 1000 });

describe('resetShown', () => {
  it('shows リセット to the host', () => {
    expect(resetShown(lobby(), 'a', 1000)).toBe(true);
  });

  it('hides it from others until the table has been quiet for over ten minutes', () => {
    expect(resetShown(lobby(), 'b', 1000)).toBe(false);
    expect(resetShown(lobby(), 'b', 1001 + STALE_ROOM_MS)).toBe(true);
  });

  it('hides it while there is no table', () => {
    expect(resetShown(null, 'a', 1000)).toBe(false);
  });

  it('shows it to everyone once the match has finished', () => {
    const started = playing([0, 'a'], [1, 'c']);
    const finished = { ...started, state: { ...liveState(started), finished: true } };
    expect(resetShown(hostedRoom(finished, { updatedAt: 1000 }), 'b', 1000)).toBe(true);
  });
});

describe('gatedHittable', () => {
  const target = () => ({ setInteractive: vi.fn(), disableInteractive: vi.fn() });

  it('arms the target only while it is allowed', () => {
    const allowed = target();
    const refused = target();

    gatedHittable(allowed, () => true).setInteractive({ useHandCursor: true });
    gatedHittable(refused, () => false).setInteractive({ useHandCursor: true });

    expect(allowed.setInteractive).toHaveBeenCalledWith({ useHandCursor: true });
    expect(refused.setInteractive).not.toHaveBeenCalled();
    expect(refused.disableInteractive).toHaveBeenCalled();
  });

  it('always lets the target be disarmed', () => {
    const button = target();

    gatedHittable(button, () => false).disableInteractive();

    expect(button.disableInteractive).toHaveBeenCalled();
  });
});

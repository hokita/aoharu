import type { HostedRoom } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { joinAction, seatAllowed, seatTapAction } from '../ui/life/lobbyActions';
import { hostedRoom } from './support/fakeRoomBackend';
import { lobbyWith } from './support/roomFixtures';

const lobby = (): HostedRoom => hostedRoom(lobbyWith([0, 'a', 'あか']), { updatedAt: 1000 });

describe('seatTapAction', () => {
  it('leaves when the player taps their own seat', () => {
    expect(seatTapAction(lobby(), 'a', 0)).toEqual({ type: 'leave' });
  });

  it('asks for a name before taking another seat', () => {
    expect(seatTapAction(lobby(), 'a', 1)).toBe('prompt');
    expect(seatTapAction(lobby(), 'b', 1)).toBe('prompt');
  });
});

describe('joinAction', () => {
  it('joins with the table code', () => {
    expect(joinAction(lobby(), 2, 'みどり')).toEqual({
      type: 'join',
      code: 'ABC234',
      seat: 2,
      name: 'みどり',
    });
  });

  it('has nothing to join before the table exists', () => {
    expect(joinAction(null, 2, 'みどり')).toBeNull();
  });
});

describe('seatAllowed', () => {
  it("offers a free seat and the player's own seat, not one someone else holds", () => {
    expect(seatAllowed(lobby(), 'b', 1, 1000)).toBe(true);
    expect(seatAllowed(lobby(), 'a', 0, 1000)).toBe(true);
    expect(seatAllowed(lobby(), 'b', 0, 1000)).toBe(false);
  });

  it('offers nothing before the table exists', () => {
    expect(seatAllowed(null, 'a', 0, 1000)).toBe(false);
  });
});

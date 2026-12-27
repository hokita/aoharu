import type { HostedRoom } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { boardExitAction, joinAction, seatAllowed, seatTapAction } from '../ui/life/lobbyActions';
import { hostedRoom } from './support/fakeRoomBackend';
import { liveState, lobbyWith, playing } from './support/roomFixtures';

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

describe('boardExitAction on メニューへ', () => {
  const duo = () => playing([0, 'a', 'あか'], [1, 'b', 'あお']);

  it('leaves a finished game, so the room can empty', () => {
    const room = duo();
    const finished = hostedRoom({ ...room, state: { ...liveState(room), finished: true } });
    expect(boardExitAction(finished, 'a')).toEqual({ type: 'leave' });
  });

  it('leaves a solo game in progress, which deletes the room', () => {
    expect(boardExitAction(hostedRoom(playing([0, 'a', 'あか'])), 'a')).toEqual({ type: 'leave' });
  });

  it('stays in a game others are still playing, so the player can come back', () => {
    expect(boardExitAction(hostedRoom(duo()), 'a')).toBeNull();
  });

  it('sends nothing for a room it is not in, or one that is gone', () => {
    expect(boardExitAction(hostedRoom(playing([0, 'b', 'あお'])), 'a')).toBeNull();
    expect(boardExitAction(null, 'a')).toBeNull();
  });
});

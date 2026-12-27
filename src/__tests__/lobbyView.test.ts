import { describe, expect, it } from 'vitest';
import { LOBBY_IDLE_MS, lobbyView, type RoomSummary } from '../core/lobbyView';

const NOW = 10_000_000;

function summary(id: string, over: Partial<RoomSummary> = {}): RoomSummary {
  return {
    id,
    phase: 'lobby',
    members: [`host-${id}`],
    freeSeats: 3,
    updatedAt: NOW - 1000,
    ...over,
  };
}

describe('lobbyView', () => {
  it('drops rooms idle for more than an hour', () => {
    const view = lobbyView(
      [
        summary('fresh'),
        summary('edge', { updatedAt: NOW - LOBBY_IDLE_MS }),
        summary('old', { updatedAt: NOW - LOBBY_IDLE_MS - 1 }),
      ],
      new Set(),
      'me',
      NOW,
    );

    expect(view.openRooms.map((room) => room.id)).toEqual(['fresh', 'edge']);
  });

  it('puts rooms with a friend in them first, newest first in each list', () => {
    const view = lobbyView(
      [
        summary('stranger-new', { updatedAt: NOW - 10 }),
        summary('friend-old', { members: ['pal'], updatedAt: NOW - 500 }),
        summary('stranger-old', { updatedAt: NOW - 900 }),
        summary('friend-new', { members: ['x', 'pal'], updatedAt: NOW - 20 }),
      ],
      new Set(['pal']),
      'me',
      NOW,
    );

    expect(view.friendRooms.map((room) => room.id)).toEqual(['friend-new', 'friend-old']);
    expect(view.openRooms.map((room) => room.id)).toEqual(['stranger-new', 'stranger-old']);
  });

  it('lists only rooms a newcomer could join: in the lobby with a free seat', () => {
    const view = lobbyView(
      [
        summary('full', { freeSeats: 0 }),
        summary('playing', { phase: 'playing' }),
        summary('open'),
      ],
      new Set(),
      'me',
      NOW,
    );

    expect(view.openRooms.map((room) => room.id)).toEqual(['open']);
  });

  it("keeps the player's own rooms apart, even mid-match, so they can go back in", () => {
    const view = lobbyView(
      [
        summary('mine', { phase: 'playing', members: ['me', 'pal'], freeSeats: 0 }),
        summary('open'),
      ],
      new Set(['pal']),
      'me',
      NOW,
    );

    expect(view.myRooms.map((room) => room.id)).toEqual(['mine']);
    expect(view.friendRooms).toEqual([]);
    expect(view.openRooms.map((room) => room.id)).toEqual(['open']);
  });
});

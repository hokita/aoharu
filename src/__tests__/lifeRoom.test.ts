import { describe, expect, it } from 'vitest';

import {
  canStart,
  claimSeat,
  createRoom,
  type Room,
  releaseSeat,
  SEAT_COUNT,
  seatOf,
} from '../core/life/room';

/** A lobby with the given seats already claimed. */
function lobbyWith(...claims: [number, string][]): Room {
  return claims.reduce((room, [seat, clientId]) => claimSeat(room, seat, clientId), createRoom());
}

describe('createRoom', () => {
  it('is an empty lobby at version 0', () => {
    expect(createRoom()).toEqual({
      phase: 'lobby',
      seats: [null, null, null, null],
      owners: [],
      state: null,
      version: 0,
    });
  });

  it('has one seat per label', () => {
    expect(createRoom().seats).toHaveLength(SEAT_COUNT);
  });
});

describe('claimSeat', () => {
  it('puts the client in an empty seat', () => {
    expect(claimSeat(createRoom(), 1, 'cid-a').seats).toEqual([null, 'cid-a', null, null]);
  });

  it('leaves a seat held by someone else alone', () => {
    const room = lobbyWith([1, 'cid-a']);

    expect(claimSeat(room, 1, 'cid-b')).toBe(room);
  });

  // A mis-tap must not strand a seat that only リセット could free.
  it('releases the client’s previous seat when they claim another', () => {
    const room = claimSeat(lobbyWith([0, 'cid-a']), 2, 'cid-a');

    expect(room.seats).toEqual([null, null, 'cid-a', null]);
  });

  it('is a no-op on an out-of-range seat', () => {
    const room = createRoom();

    expect(claimSeat(room, -1, 'cid-a')).toBe(room);
    expect(claimSeat(room, SEAT_COUNT, 'cid-a')).toBe(room);
  });

  it('leaves the room it was given untouched', () => {
    const before = createRoom();

    claimSeat(before, 0, 'cid-a');

    expect(before.seats).toEqual([null, null, null, null]);
  });

  it('preserves version', () => {
    const room = { ...createRoom(), version: 7 };

    expect(claimSeat(room, 0, 'cid-a').version).toBe(7);
  });
});

describe('releaseSeat', () => {
  it('empties the seat the client holds', () => {
    expect(releaseSeat(lobbyWith([2, 'cid-a']), 'cid-a').seats).toEqual([null, null, null, null]);
  });

  it('is a no-op for a client holding no seat', () => {
    const room = lobbyWith([2, 'cid-a']);

    expect(releaseSeat(room, 'cid-b')).toBe(room);
  });
});

describe('seatOf', () => {
  it('finds the seat a client holds', () => {
    expect(seatOf(lobbyWith([3, 'cid-a']), 'cid-a')).toBe(3);
  });

  it('is null for a client with no seat', () => {
    expect(seatOf(createRoom(), 'cid-a')).toBeNull();
  });

  // Seat 0 is falsy: a caller testing truthiness would read it as "no seat".
  it('returns 0 for the first seat, not null', () => {
    expect(seatOf(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(0);
  });
});

describe('canStart', () => {
  it('is false with nobody seated', () => {
    expect(canStart(createRoom())).toBe(false);
  });

  // A solo run goes through the same lobby as a four-player match.
  it('is true with a single player', () => {
    expect(canStart(lobbyWith([0, 'cid-a']))).toBe(true);
  });

  it('is true with every seat taken', () => {
    expect(canStart(lobbyWith([0, 'a'], [1, 'b'], [2, 'c'], [3, 'd']))).toBe(true);
  });
});

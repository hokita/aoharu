import {
  applySpin,
  canStart,
  claimSeat,
  createRoom,
  GOAL_INDEX,
  releaseSeat,
  resetRoom,
  SEAT_COUNT,
  SEAT_LABELS,
  seatOf,
  startMatch,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { liveState, lobbyWith, parsedRoom, playing } from './support/roomFixtures';

describe('createRoom', () => {
  it('is an empty lobby at version 0', () => {
    expect(createRoom()).toEqual({
      phase: 'lobby',
      seats: [null, null, null, null],
      names: [null, null, null, null],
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
    expect(claimSeat(createRoom(), 1, 'cid-a', 'ひろ').seats).toEqual([null, 'cid-a', null, null]);
  });

  it('leaves a seat held by someone else alone', () => {
    const room = lobbyWith([1, 'cid-a']);

    expect(claimSeat(room, 1, 'cid-b', 'ひろ')).toBe(room);
  });

  it('releases the client’s previous seat when they claim another', () => {
    const room = claimSeat(lobbyWith([0, 'cid-a']), 2, 'cid-a', 'ひろ');

    expect(room.seats).toEqual([null, null, 'cid-a', null]);
  });

  it('is a no-op on an out-of-range seat', () => {
    const room = createRoom();

    expect(claimSeat(room, -1, 'cid-a', 'ひろ')).toBe(room);
    expect(claimSeat(room, SEAT_COUNT, 'cid-a', 'ひろ')).toBe(room);
  });

  it('leaves the room it was given untouched', () => {
    const before = createRoom();

    claimSeat(before, 0, 'cid-a', 'ひろ');

    expect(before.seats).toEqual([null, null, null, null]);
  });

  it('preserves version', () => {
    const room = { ...createRoom(), version: 7 };

    expect(claimSeat(room, 0, 'cid-a', 'ひろ').version).toBe(7);
  });

  it('is a no-op once phase is playing', () => {
    const room = playing([0, 'cid-a']);

    expect(claimSeat(room, 1, 'cid-b', 'ひろ')).toBe(room);
  });

  it('stores the name at the claimed seat', () => {
    expect(claimSeat(createRoom(), 1, 'cid-a', 'ひろ').names).toEqual([null, 'ひろ', null, null]);
  });

  it('moves the name with the client when they claim a second seat', () => {
    const room = claimSeat(lobbyWith([0, 'cid-a', 'ひろ']), 2, 'cid-a', 'ひろ');

    expect(room.names).toEqual([null, null, 'ひろ', null]);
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

  it('clears the name along with the seat', () => {
    expect(releaseSeat(lobbyWith([2, 'cid-a', 'ひろ']), 'cid-a').names).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it('preserves version', () => {
    const room = { ...lobbyWith([2, 'cid-a']), version: 4 };

    expect(releaseSeat(room, 'cid-a').version).toBe(4);
  });
});

describe('seatOf', () => {
  it('finds the seat a client holds', () => {
    expect(seatOf(lobbyWith([3, 'cid-a']), 'cid-a')).toBe(3);
  });

  it('is null for a client with no seat', () => {
    expect(seatOf(createRoom(), 'cid-a')).toBeNull();
  });

  it('returns 0 for the first seat, not null', () => {
    expect(seatOf(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(0);
  });
});

describe('canStart', () => {
  it('is false with nobody seated', () => {
    expect(canStart(createRoom())).toBe(false);
  });

  it('is true with a single player', () => {
    expect(canStart(lobbyWith([0, 'cid-a']))).toBe(true);
  });

  it('is true with every seat taken', () => {
    expect(canStart(lobbyWith([0, 'a'], [1, 'b'], [2, 'c'], [3, 'd']))).toBe(true);
  });

  it('is false once phase is playing', () => {
    expect(canStart(playing([0, 'cid-a']))).toBe(false);
  });
});

describe('startMatch', () => {
  it('opens the match', () => {
    expect(playing([0, 'cid-a']).phase).toBe('playing');
  });

  it('makes one player per claimed seat, named for the seat, in seat order', () => {
    const room = playing([2, 'cid-c'], [0, 'cid-a']);

    expect(room.state?.players.map((player) => player.name)).toEqual([
      SEAT_LABELS[0],
      SEAT_LABELS[2],
    ]);
  });

  it('lines owners up with players', () => {
    expect(playing([2, 'cid-c'], [0, 'cid-a']).owners).toEqual(['cid-a', 'cid-c']);
  });

  it('starts a solo match with one player', () => {
    expect(playing([1, 'cid-b']).state?.players).toHaveLength(1);
  });

  it('is a no-op with nobody seated', () => {
    const room = createRoom();

    expect(startMatch(room)).toBe(room);
  });

  it('is a no-op on a match already running', () => {
    const room = playing([0, 'cid-a']);

    expect(startMatch(room)).toBe(room);
  });

  it('names the players from the lobby names, in seat order', () => {
    const room = playing([2, 'cid-c', 'さくら'], [0, 'cid-a', 'ひろ']);

    expect(room.state?.players.map((player) => player.name)).toEqual(['ひろ', 'さくら']);
  });

  it('falls back to the seat label when a name is missing', () => {
    const room = { ...lobbyWith([1, 'cid-b']), names: [null, null, null, null] };

    expect(startMatch(room).state?.players.map((player) => player.name)).toEqual([SEAT_LABELS[1]]);
  });

  it('preserves version', () => {
    expect(startMatch({ ...lobbyWith([0, 'cid-a']), version: 5 }).version).toBe(5);
  });

  it('carries a names array even when the lobby it came from had none', () => {
    const legacy = parsedRoom({ ...lobbyWith([1, 'cid-b']), names: undefined });

    expect(startMatch(legacy).names).toEqual([null, null, null, null]);
  });
});

describe('applySpin', () => {
  it('moves the acting player through the reducer', () => {
    const room = applySpin(playing([0, 'cid-a']), { type: 'spin', roll: 3, draw: 0.5 });

    expect(room.state?.players[0].position).toBe(3);
  });

  it('is a no-op in the lobby', () => {
    const room = lobbyWith([0, 'cid-a']);

    expect(applySpin(room, { type: 'spin', roll: 3, draw: 0.5 })).toBe(room);
  });

  it('preserves version', () => {
    const room = { ...playing([0, 'cid-a']), version: 9 };

    expect(applySpin(room, { type: 'spin', roll: 1, draw: 0 }).version).toBe(9);
  });

  it('is a no-op on a null state', () => {
    const room = { ...playing([0, 'cid-a']), state: null };

    expect(applySpin(room, { type: 'spin', roll: 3, draw: 0.5 })).toBe(room);
  });

  it('carries a names array even when the room it came from had none', () => {
    const legacy = parsedRoom({ ...playing([0, 'cid-a']), names: undefined });

    expect(applySpin(legacy, { type: 'spin', roll: 3, draw: 0.5 }).names).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it('clears a stale goal flag that disagrees with position, so the player rejoins rotation', () => {
    const base = playing([0, 'cid-a'], [1, 'cid-b']);
    const legacyState = liveState(base);
    const legacy = {
      ...base,
      state: {
        ...legacyState,
        turn: 0,
        players: [
          { ...legacyState.players[0], position: 0, goal: false },
          { ...legacyState.players[1], position: 23, goal: true },
        ],
      },
    };

    const next = applySpin(legacy, { type: 'spin', roll: 3, draw: 0.5 });

    expect(next.state?.turn).toBe(1);
    expect(next.state?.players[1].goal).toBe(false);
    expect(next.state?.players[1].position).toBe(23);
  });

  it('leaves a genuine goal flag alone', () => {
    const base = playing([0, 'cid-a'], [1, 'cid-b']);
    const legacyState = liveState(base);
    const room = {
      ...base,
      state: {
        ...legacyState,
        turn: 0,
        players: [
          { ...legacyState.players[0], position: 0, goal: false },
          { ...legacyState.players[1], position: GOAL_INDEX, goal: true },
        ],
      },
    };

    const next = applySpin(room, { type: 'spin', roll: 3, draw: 0.5 });

    expect(next.state?.turn).toBe(0);
    expect(next.state?.players[1].goal).toBe(true);
  });
});

describe('resetRoom', () => {
  it('returns an empty lobby', () => {
    const reset = resetRoom(playing([0, 'cid-a'], [1, 'cid-b']));

    expect(reset.phase).toBe('lobby');
    expect(reset.seats).toEqual([null, null, null, null]);
    expect(reset.owners).toEqual([]);
    expect(reset.state).toBeNull();
  });

  it('clears the names', () => {
    expect(resetRoom(playing([0, 'cid-a', 'ひろ'])).names).toEqual([null, null, null, null]);
  });

  it('carries the version forward rather than resetting it', () => {
    expect(resetRoom({ ...createRoom(), version: 12 }).version).toBe(12);
  });
});

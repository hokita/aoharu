import { describe, expect, it } from 'vitest';

import { AWARD_BONUS, AWARDS, type Award } from '../core/life/awards';
import { GOAL_INDEX, REST_STRESS_MIN, restRelief } from '../core/life/board';
import { CHILD_BONUS } from '../core/life/romance';
import {
  applyAdvance,
  applyBuy,
  applyChoose,
  applyExam,
  applyPlay,
  applyRest,
  applySpin,
  canAdvance,
  canRestNow,
  canStart,
  canUseCards,
  claimSeat,
  createRoom,
  isMatchLive,
  isMyTurn,
  isRenderable,
  mustChooseJob,
  mustExamNow,
  nameAt,
  playerIndexOf,
  type Room,
  rankPlayers,
  releaseSeat,
  resetRoom,
  SEAT_COUNT,
  SEAT_LABELS,
  seatOf,
  seatOfPlayer,
  startMatch,
} from '../core/life/room';
import { START_STATS } from '../core/life/stats';
import {
  atJobStage,
  atUniversity,
  lastLike,
  liveState,
  lobbyWith,
  parsedPlayer,
  parsedRoom,
  player,
  playing,
  spun,
  stateWith,
} from './support/roomFixtures';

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

describe('isMyTurn', () => {
  it('is true for the owner of the acting player', () => {
    expect(isMyTurn(playing([0, 'cid-a'], [1, 'cid-b']), 'cid-a')).toBe(true);
  });

  it('is false for a player waiting their turn', () => {
    expect(isMyTurn(playing([0, 'cid-a'], [1, 'cid-b']), 'cid-b')).toBe(false);
  });

  it('is false for a spectator', () => {
    expect(isMyTurn(playing([0, 'cid-a']), 'cid-z')).toBe(false);
  });

  it('is false in the lobby', () => {
    expect(isMyTurn(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(false);
  });

  it('follows the turn to the next player', () => {
    const room = applySpin(playing([0, 'cid-a'], [1, 'cid-b']), {
      type: 'spin',
      roll: 2,
      draw: 0,
    });

    expect(isMyTurn(room, 'cid-a')).toBe(false);
    expect(isMyTurn(room, 'cid-b')).toBe(true);
  });

  it('is false once the match is finished', () => {
    let room = playing([0, 'cid-a']);
    while (room.state?.finished === false) {
      const spun = applySpin(room, { type: 'spin', roll: 6, draw: 0 });
      if (spun.state !== room.state) {
        room = spun;
        continue;
      }
      const examined = applyExam(room, 6);
      room = examined.state !== room.state ? examined : applyChoose(room, 'freeter');
    }

    expect(room.state?.players[0].position).toBe(GOAL_INDEX);
    expect(isMyTurn(room, 'cid-a')).toBe(false);
  });
});

describe('playerIndexOf', () => {
  it('finds the player index a client owns', () => {
    expect(playerIndexOf(playing([2, 'cid-c'], [0, 'cid-a']), 'cid-c')).toBe(1);
  });

  it('is null for a spectator', () => {
    expect(playerIndexOf(playing([0, 'cid-a']), 'cid-z')).toBeNull();
  });

  it('returns 0 for the first player, not null', () => {
    expect(playerIndexOf(playing([0, 'cid-a']), 'cid-a')).toBe(0);
  });
});

function thrower(room: Room): string {
  return room.owners[liveState(room).last?.player ?? 0];
}

describe('canAdvance', () => {
  it('lets the player who threw the dice advance the popup', () => {
    const room = spun();

    expect(canAdvance(room, thrower(room))).toBe(true);
  });

  it('does not let the next player advance it', () => {
    const room = spun();
    const next = room.owners[liveState(room).turn];

    expect(next).not.toBe(thrower(room));
    expect(isMyTurn(room, next)).toBe(true);
    expect(canAdvance(room, next)).toBe(false);
  });

  it('does not let a spectator advance it', () => {
    expect(canAdvance(spun(), 'nobody')).toBe(false);
  });

  it('refuses once the popup is closed', () => {
    const room = spun();
    const closed = applyAdvance(applyAdvance(room));

    expect(liveState(closed).last?.step).toBe(2);
    expect(canAdvance(closed, thrower(room))).toBe(false);
  });

  it('refuses in a lobby', () => {
    expect(canAdvance(createRoom(), 'anyone')).toBe(false);
  });

  it('refuses before anyone has moved', () => {
    expect(canAdvance(playing([0, 'a'], [1, 'b']), 'a')).toBe(false);
  });

  it('refuses a legacy log with no step, even for the thrower', () => {
    const room = spun();
    const state = liveState(room);
    const legacy = parsedRoom({
      ...room,
      state: { ...state, last: lastLike({ player: state.last?.player }) },
    });

    expect(canAdvance(legacy, thrower(room))).toBe(false);
  });
});

describe('applyAdvance', () => {
  it('walks the popup forward', () => {
    expect(liveState(applyAdvance(spun())).last?.step).toBe(1);
  });

  it('leaves a lobby alone', () => {
    const lobby = createRoom();

    expect(applyAdvance(lobby)).toEqual(lobby);
  });

  it('normalises names, like applySpin', () => {
    const room = parsedRoom({ ...spun(), names: undefined });

    expect(applyAdvance(room).names).toHaveLength(SEAT_COUNT);
  });
});

describe('rankPlayers', () => {
  const award = (id: string): Award => {
    const found = AWARDS.find((entry) => entry.id === id);
    if (found === undefined) throw new Error(`no award ${id}`);
    return found;
  };

  it('ranks descending by score', () => {
    const state = stateWith(
      player('P1', { ...START_STATS, money: 50 }),
      player('P2', { ...START_STATS, money: 200 }),
    );

    expect(rankPlayers(state)).toEqual([
      { name: 'P2', index: 1, total: 200 + AWARD_BONUS, awards: [award('money')] },
      { name: 'P1', index: 0, total: 50 + AWARD_BONUS, awards: [award('calm')] },
    ]);
  });

  it('breaks a tie by ascending player index', () => {
    const state = stateWith(
      player('P1'),
      player('P2', { ...START_STATS, smart: 110, stress: 10 }),
      player('P3', { ...START_STATS, art: 110, stress: 10 }),
    );

    expect(rankPlayers(state).map((entry) => entry.total)).toEqual([300, 300, 300]);
    expect(rankPlayers(state).map((entry) => entry.index)).toEqual([0, 1, 2]);
  });

  it('credits each child on top of the stats', () => {
    const parent = { ...player('P1'), partner: 'married' as const, children: 2 };
    const state = stateWith(parent, player('P2', { ...START_STATS, money: 150 }));

    expect(rankPlayers(state)).toEqual([
      {
        name: 'P1',
        index: 0,
        total: START_STATS.money + 2 * CHILD_BONUS + 2 * AWARD_BONUS,
        awards: [award('calm'), award('family')],
      },
      { name: 'P2', index: 1, total: 150 + AWARD_BONUS, awards: [award('money')] },
    ]);
  });

  it('credits each award on top of the stats', () => {
    const painter = player('P1', { ...START_STATS, art: 400, stress: 900 });
    const state = stateWith(painter, player('P2', { ...START_STATS, money: 900 }));

    const ranked = rankPlayers(state);
    expect(ranked.find((entry) => entry.index === 0)).toEqual({
      name: 'P1',
      index: 0,
      total: START_STATS.money + 400 - 900 + AWARD_BONUS,
      awards: [award('art')],
    });
  });

  it('ranks a legacy player as childless rather than throwing', () => {
    const { partner: _partner, children: _children, ...legacy } = player('P1');
    const state = stateWith(parsedPlayer(legacy));

    expect(rankPlayers(state)).toEqual([
      {
        name: 'P1',
        index: 0,
        total: START_STATS.money + 2 * AWARD_BONUS,
        awards: [award('money'), award('calm')],
      },
    ]);
  });
});

describe('nameAt', () => {
  it('returns the name held at a seat', () => {
    expect(nameAt(lobbyWith([1, 'cid-a', 'ひろ']), 1)).toBe('ひろ');
  });

  it('is null for an empty seat', () => {
    expect(nameAt(createRoom(), 0)).toBeNull();
  });

  it('is null when the document has no names array at all', () => {
    const room = parsedRoom({ ...createRoom(), names: undefined });

    expect(nameAt(room, 0)).toBeNull();
  });

  it('is null for a non-string, however rule-legal', () => {
    const room = parsedRoom({ ...createRoom(), names: [42, null, null, null] });

    expect(nameAt(room, 0)).toBeNull();
  });

  it('is null for an empty string, which would draw as a nameless row', () => {
    expect(nameAt({ ...createRoom(), names: ['', null, null, null] }, 0)).toBeNull();
  });

  it('clamps an over-long name without splitting a surrogate pair', () => {
    const room = { ...createRoom(), names: ['\u{1F3A9}'.repeat(40), null, null, null] };
    const clamped = nameAt(room, 0) ?? '';

    expect([...clamped]).toHaveLength(24);
    expect(clamped.endsWith('\u{1F3A9}')).toBe(true);
  });
});

describe('name length', () => {
  it('lets a clamped name through isRenderable', () => {
    const lobby = { ...createRoom(), names: ['\u{1F3A9}'.repeat(40), null, null, null] };
    const room = startMatch(claimSeat(lobby, 0, 'cid-a', '\u{1F3A9}'.repeat(40)));

    expect(nameAt(room, 0)).toBe('\u{1F3A9}'.repeat(24));
    expect(isRenderable(room)).toBe(true);
  });

  it('still rejects a name longer than the clamp would ever produce', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const players = [{ ...state.players[0], name: '\u{1F3A9}'.repeat(25) }];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });
});

describe('seatOfPlayer', () => {
  it('maps a player index back to the seat it came from', () => {
    const room = playing([2, 'cid-c'], [0, 'cid-a']);

    expect(seatOfPlayer(room, 0)).toBe(0);
    expect(seatOfPlayer(room, 1)).toBe(2);
  });

  it('is null for a player index nobody occupies', () => {
    expect(seatOfPlayer(playing([0, 'cid-a']), 3)).toBeNull();
  });

  it('is null when owners names a client no seat holds', () => {
    const room = { ...playing([0, 'cid-a']), owners: ['cid-ghost'] };

    expect(seatOfPlayer(room, 0)).toBeNull();
  });

  it('is null when seats is not an array at all', () => {
    const room = parsedRoom({ ...playing([0, 'cid-a']), seats: undefined });

    expect(seatOfPlayer(room, 0)).toBeNull();
  });
});

describe('isMatchLive', () => {
  it('is true for a match still being played', () => {
    expect(isMatchLive(playing([0, 'cid-a'], [1, 'cid-b']))).toBe(true);
  });

  it('is false in the lobby', () => {
    expect(isMatchLive(lobbyWith([0, 'cid-a']))).toBe(false);
  });

  it('is false once every player has reached the goal', () => {
    const room = playing([0, 'cid-a']);
    const finished = {
      ...room,
      state: { ...liveState(room), finished: true },
    };

    expect(isMatchLive(finished)).toBe(false);
  });

  it('is true when the state carries no finished flag', () => {
    const room = playing([0, 'cid-a']);
    const legacy = parsedRoom({
      ...room,
      state: { ...liveState(room), finished: undefined },
    });

    expect(isMatchLive(legacy)).toBe(true);
  });

  it('is true for a playing room with no state at all', () => {
    expect(isMatchLive({ ...createRoom(), phase: 'playing' })).toBe(true);
  });

  it('is true for a playing room whose state field is missing', () => {
    const { state: _dropped, ...legacy } = { ...createRoom(), phase: 'playing' as const };

    expect(isMatchLive(parsedRoom(legacy))).toBe(true);
  });

  it('is true for a finished match the board could not draw', () => {
    const room = playing([0, 'cid-a']);
    const broken = parsedRoom({
      ...room,
      state: {
        ...liveState(room),
        finished: true,
        players: [{ ...liveState(room).players[0], stats: {} }],
      },
    });

    expect(isRenderable(broken)).toBe(false);
    expect(isMatchLive(broken)).toBe(true);
  });

  it('never throws on a state that is not an object', () => {
    for (const state of ['finished', 7, true, []]) {
      expect(() =>
        isMatchLive(parsedRoom({ ...createRoom(), phase: 'playing', state })),
      ).not.toThrow();
    }
  });
});

describe('applyChoose', () => {
  it('folds a choose for the turn player', () => {
    const chosen = applyChoose(atJobStage([0, 'cid-a'], [1, 'cid-b']), 'freeter');

    expect(chosen.state?.players[0].job).toBe('freeter');
    expect(chosen.state?.last?.job).toBe('freeter');
    expect(chosen.state?.turn).toBe(1);
  });

  it('does nothing in the lobby', () => {
    const lobby = lobbyWith([0, 'cid-a']);

    expect(applyChoose(lobby, 'freeter')).toBe(lobby);
  });
});

describe('mustChooseJob', () => {
  it('is true only for the turn owner while their choice is pending', () => {
    const room = atJobStage([0, 'cid-a'], [1, 'cid-b']);
    expect(mustChooseJob(room, 'cid-a')).toBe(true);
    expect(mustChooseJob(room, 'cid-b')).toBe(false);
    expect(mustChooseJob(room, 'cid-z')).toBe(false);

    const chosen = applyChoose(room, 'freeter');
    expect(mustChooseJob(chosen, 'cid-a')).toBe(false);
    expect(mustChooseJob(chosen, 'cid-b')).toBe(true);
  });

  it('is false in the lobby and through school', () => {
    expect(mustChooseJob(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(false);
    expect(mustChooseJob(playing([0, 'cid-a']), 'cid-a')).toBe(false);
  });

  it('opens at 大学 for a player the exam failed, and for nobody else', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const state = liveState(room);
    const withFlag = (graduated: boolean | null): Room => ({
      ...room,
      state: {
        ...state,
        players: state.players.map((p, i) => (i === 0 ? { ...p, graduated } : p)),
      },
    });

    expect(mustChooseJob(withFlag(false), 'cid-a')).toBe(true);
    expect(mustChooseJob(withFlag(false), 'cid-b')).toBe(false);
    expect(mustChooseJob(withFlag(true), 'cid-a')).toBe(false);
    expect(mustChooseJob(withFlag(null), 'cid-a')).toBe(false);
  });
});

describe('mustExamNow', () => {
  it('asks only the turn player', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    expect(mustExamNow(room, 'cid-a')).toBe(true);
    expect(mustExamNow(room, 'cid-b')).toBe(false);
    expect(mustExamNow(room, 'cid-z')).toBe(false);
  });

  it('stops asking once the throw lands', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const thrown = applyExam(room, 6);
    expect(mustExamNow(thrown, 'cid-a')).toBe(false);
    expect(mustExamNow(thrown, 'cid-b')).toBe(true);
  });

  it('asks nobody in a lobby or in school', () => {
    expect(mustExamNow(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(false);
    expect(mustExamNow(playing([0, 'cid-a']), 'cid-a')).toBe(false);
  });
});

describe('applyExam', () => {
  it('folds the throw into the state', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const thrown = applyExam(room, 6);
    expect(thrown.state?.players[0].graduated).toBe(true);
    expect(thrown.state?.last?.exam?.roll).toBe(6);
  });

  it('changes nothing in a lobby', () => {
    const room = lobbyWith([0, 'cid-a']);
    expect(applyExam(room, 6)).toBe(room);
  });

  it('changes nothing outside 大学', () => {
    const room = playing([0, 'cid-a']);
    expect(applyExam(room, 6).state).toEqual(room.state);
  });
});

describe('card actions through the room', () => {
  it('applyBuy folds a buy for the turn player', () => {
    const room = applyBuy(playing([0, 'cid-a']), 0);

    expect(room.state?.players[0].cards).toHaveLength(1);
  });

  it('applyPlay folds a play', () => {
    const base = playing([0, 'cid-a']);
    const armed: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        players: base.state.players.map((p) => ({ ...p, cards: ['charm'] })),
      },
    };
    const room = applyPlay(armed, { card: 'charm' });

    expect(room.state?.players[0].shield).toBe(true);
  });

  it('both no-op outside a live match', () => {
    const lobby = createRoom();
    expect(applyBuy(lobby, 0)).toBe(lobby);
    expect(applyPlay(lobby, { card: 'charm' })).toBe(lobby);
  });
});

describe('canUseCards', () => {
  it('is true for the turn player with a card or the price, in a closed window', () => {
    const base = playing([0, 'cid-a'], [1, 'cid-b']);
    expect(canUseCards(base, 'cid-a')).toBe(true);
    expect(canUseCards(base, 'cid-b')).toBe(false);
    expect(canUseCards(base, 'cid-nobody')).toBe(false);
  });

  it('is false while a popup is open', () => {
    const base = playing([0, 'cid-a']);
    const open: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        last: {
          player: 0,
          roll: 1,
          from: 0,
          to: 1,
          event: { label: 'x', effects: { money: 1 } },
          advancedFrom: null,
          step: 0,
        },
      },
    };

    expect(canUseCards(open, 'cid-a')).toBe(false);
  });

  it('is false for a broke, cardless player', () => {
    const base = playing([0, 'cid-a']);
    const broke: Room = {
      ...base,
      state: base.state && {
        ...base.state,
        players: base.state.players.map((p) => ({ ...p, stats: { ...p.stats, money: 0 } })),
      },
    };

    expect(canUseCards(broke, 'cid-a')).toBe(false);
  });
});

describe('rest through the room', () => {
  const stressed = (stress: number): Room => {
    const room = playing([0, 'cid-a'], [1, 'cid-b']);
    return {
      ...room,
      state: room.state && {
        ...room.state,
        players: room.state.players.map((p, i) =>
          i === 0 ? { ...p, stats: { ...p.stats, stress } } : p,
        ),
      },
    };
  };

  it('sheds the turn player’s stress and passes the turn', () => {
    const rested = applyRest(stressed(90));

    expect(rested.state?.players[0].stats.stress).toBe(90 - restRelief(0));
    expect(rested.state?.turn).toBe(1);
  });

  it('leaves a lobby alone', () => {
    const lobby = lobbyWith([0, 'cid-a']);

    expect(applyRest(lobby)).toBe(lobby);
  });

  it('writes a room every client still accepts', () => {
    expect(isRenderable(applyRest(stressed(90)))).toBe(true);
  });

  it('offers やすむ to the turn player once stress reaches the threshold', () => {
    const room = stressed(REST_STRESS_MIN);

    expect(canRestNow(room, 'cid-a')).toBe(true);
    expect(canRestNow(room, 'cid-b')).toBe(false);
    expect(canRestNow(room, 'cid-nobody')).toBe(false);
  });

  it('holds やすむ back below the threshold', () => {
    expect(canRestNow(stressed(REST_STRESS_MIN - 1), 'cid-a')).toBe(false);
  });
});

import {
  AWARD_BONUS,
  AWARDS,
  type Award,
  applyAdvance,
  applyChoose,
  applyExam,
  applySpin,
  CHILD_BONUS,
  canAdvance,
  claimSeat,
  createRoom,
  GOAL_INDEX,
  isMyTurn,
  isRenderable,
  nameAt,
  playerIndexOf,
  type Room,
  rankPlayers,
  SEAT_COUNT,
  START_STATS,
  seatOfPlayer,
  startMatch,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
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

function thrower(room: Room): string {
  return room.owners[liveState(room).last?.player ?? 0];
}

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
      nameDraw: 0,
    });

    expect(isMyTurn(room, 'cid-a')).toBe(false);
    expect(isMyTurn(room, 'cid-b')).toBe(true);
  });

  it('is false once the match is finished', () => {
    let room = playing([0, 'cid-a']);
    while (room.state?.finished === false) {
      const spun = applySpin(room, { type: 'spin', roll: 6, draw: 0, nameDraw: 0 });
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
  it('closes the popup', () => {
    expect(liveState(applyAdvance(spun())).last?.step).toBe(2);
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

import { describe, expect, it } from 'vitest';

import { AWARD_BONUS, AWARDS, type Award } from '../core/life/awards';
import { GOAL_INDEX, REST_STRESS_MIN, restRelief, STAGES, TIERS } from '../core/life/board';
import { MAX_ROLL_DELTA } from '../core/life/cards';
import { UNIVERSITY_STAGE } from '../core/life/exam';
import { JOB_STAGE } from '../core/life/jobs';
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
import { type LifeState, type Player, SEQ_CEILING, type TurnLog } from '../core/life/state';
import { MAX_STAT_MAGNITUDE, START_STATS } from '../core/life/stats';

/** A player fixture with `START_STATS`, overridden by `stats` when given. */
function player(name: string, stats = START_STATS): Player {
  return {
    id: name,
    name,
    position: 0,
    stats,
    goal: false,
    job: null,
    graduated: null,
    partner: 'none',
    children: 0,
    cards: [],
    rollDelta: 0,
    forcedRoll: null,
    shield: false,
  };
}

/** A finished-shaped state: only `players` matters to `rankPlayers`. */
function stateWith(...players: Player[]): LifeState {
  return { players, turn: 0, stage: 0, last: null, finished: false, seq: 0 };
}

/**
 * A lobby with the given seats already claimed. The name defaults to the seat
 * label, so the tests written before names existed still describe the same
 * rooms.
 */
function lobbyWith(...claims: [number, string, string?][]): Room {
  return claims.reduce(
    (room, [seat, clientId, name]) => claimSeat(room, seat, clientId, name ?? SEAT_LABELS[seat]),
    createRoom(),
  );
}

/** A match already under way, started from the given seat claims. */
function playing(...claims: [number, string, string?][]): Room {
  return startMatch(lobbyWith(...claims));
}

/**
 * A `last` fixture for isRenderable tests, loosely typed on purpose: these
 * tests hand isRenderable garbage that would never come out of `reduce`.
 */
function lastLike(overrides: Record<string, unknown>): LifeState['last'] {
  return {
    player: 0,
    roll: 1,
    from: 0,
    to: 0,
    event: null,
    advancedFrom: null,
    ...overrides,
  } as unknown as LifeState['last'];
}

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

  // A mis-tap must not strand a seat that only リセット could free.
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

  it('is false once phase is playing', () => {
    expect(canStart(playing([0, 'cid-a']))).toBe(false);
  });
});

describe('startMatch', () => {
  it('opens the match', () => {
    expect(playing([0, 'cid-a']).phase).toBe('playing');
  });

  // The reducer counts players and knows nothing about seats: a P1 + P3 room
  // is a two-player game, not a four-player game with two idle tokens.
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

  // A room spread from a document written before names existed would carry no
  // names field at all, and the rules require one — スタート would be rejected
  // with nothing on screen to say why.
  it('carries a names array even when the lobby it came from had none', () => {
    const legacy = { ...lobbyWith([1, 'cid-b']), names: undefined } as unknown as Room;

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

  // Same trap as startMatch: a match opened by a client from before names
  // existed leaves every later spin unwritable.
  it('carries a names array even when the room it came from had none', () => {
    const legacy = { ...playing([0, 'cid-a']), names: undefined } as unknown as Room;

    expect(applySpin(legacy, { type: 'spin', roll: 3, draw: 0.5 }).names).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  // Codex FIX 2: a room the 24-square client wrote mid-deploy can hold an
  // early finisher at `position: 23, goal: true` — GOAL_INDEX moved to 29,
  // and 23 stopped being it. `nextTurn` reads `goal` at face value and would
  // otherwise skip player 1 forever, handing the turn straight back to
  // player 0 below rather than rotating to them.
  it('clears a stale goal flag that disagrees with position, so the player rejoins rotation', () => {
    const base = playing([0, 'cid-a'], [1, 'cid-b']);
    const legacyState = base.state as LifeState;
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
    // The flag heals in the same write; the position it disagreed with is
    // untouched, so the player keeps every stat already earned rather than
    // being reset or halted.
    expect(next.state?.players[1].goal).toBe(false);
    expect(next.state?.players[1].position).toBe(23);
  });

  // The mirror: a document this client wrote never disagrees, so a genuine
  // arrival at ゴール must still be honoured — nextTurn still skips them.
  it('leaves a genuine goal flag alone', () => {
    const base = playing([0, 'cid-a'], [1, 'cid-b']);
    const legacyState = base.state as LifeState;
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

    // Two players, so nextTurn from index 0 either lands on 1 or loops back
    // to 0 — with player 1 genuinely at ゴール it must loop back.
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

  // The trap in this module: createRoom() alone would reset version to 0 and
  // every later commit would fail its guard against the stored document.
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

  // A finished match must not leave a live ルーレット on the last player's
  // device, under the result panel.
  it('is false once the match is finished', () => {
    let room = playing([0, 'cid-a']);
    while (room.state?.finished === false) {
      const spun = applySpin(room, { type: 'spin', roll: 6, draw: 0 });
      if (spun.state !== room.state) {
        room = spun;
        continue;
      }
      // The spin was refused. Two gates can do that: 大学 wants an exam
      // thrown, 社会人 wants a job chosen. The state reference is the tell,
      // since every apply* rewraps the room either way.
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

  // Index 0 is falsy: a caller testing truthiness would read it as "no player".
  it('returns 0 for the first player, not null', () => {
    expect(playerIndexOf(playing([0, 'cid-a']), 'cid-a')).toBe(0);
  });
});

describe('isRenderable', () => {
  // Untrusted data crosses this boundary off the network — every case here
  // must return false rather than throw, whatever shape it is handed.
  it('is true for a genuine room fresh from startMatch', () => {
    expect(isRenderable(playing([0, 'cid-a'], [1, 'cid-b']))).toBe(true);
  });

  // The only prior "true" fixture had two players, so an off-by-one at the
  // SEAT_COUNT boundary — the exact bound a length check gets wrong — would
  // have passed every test here while showing エラー on every real 4-player
  // match.
  it('is true for a full four-player room', () => {
    expect(isRenderable(playing([0, 'a'], [1, 'b'], [2, 'c'], [3, 'd']))).toBe(true);
  });

  it('is true once the match has finished', () => {
    let room = playing([0, 'cid-a']);
    while (room.state?.finished === false) {
      const spun = applySpin(room, { type: 'spin', roll: 6, draw: 0 });
      if (spun.state !== room.state) {
        room = spun;
        continue;
      }
      // The spin was refused. Two gates can do that: 大学 wants an exam
      // thrown, 社会人 wants a job chosen. The state reference is the tell,
      // since every apply* rewraps the room either way.
      const examined = applyExam(room, 6);
      room = examined.state !== room.state ? examined : applyChoose(room, 'freeter');
    }

    expect(isRenderable(room)).toBe(true);
  });

  it('is false with an empty object as state', () => {
    const room = { ...playing([0, 'cid-a']), state: {} as unknown as LifeState };

    expect(isRenderable(room)).toBe(false);
  });

  it('is false when state.players is missing', () => {
    const room = playing([0, 'cid-a']);
    const { players: _players, ...rest } = room.state as LifeState;
    const state = rest as unknown as LifeState;

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when players is empty', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), players: [] };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when players is longer than SEAT_COUNT', () => {
    const room = playing([0, 'cid-a']);
    const base = (room.state as LifeState).players[0];
    const state = {
      ...(room.state as LifeState),
      players: Array.from({ length: SEAT_COUNT + 1 }, () => base),
      turn: 0,
    };
    // Matched in length to the fabricated players so this isolates the
    // SEAT_COUNT bound rather than tripping the owners/players mismatch a
    // separate test below covers on its own.
    const owners = Array.from({ length: SEAT_COUNT + 1 }, () => 'cid-a');

    expect(isRenderable({ ...room, state, owners })).toBe(false);
  });

  it('is false when owners.length does not match players.length', () => {
    const room = playing([0, 'cid-a'], [1, 'cid-b']);

    expect(isRenderable({ ...room, owners: [...room.owners, 'cid-c'] })).toBe(false);
  });

  it('is false when a player is missing position', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const { position: _position, ...rest } = state.players[0];
    const players = [rest as unknown as Player, ...state.players.slice(1)];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s position is off the board', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const players = [{ ...state.players[0], position: GOAL_INDEX + 1 }, ...state.players.slice(1)];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s position is not an integer', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const players = [{ ...state.players[0], position: 1.5 }, ...state.players.slice(1)];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s stats is not an object', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const players = [
      { ...state.players[0], stats: 'nope' as unknown as Player['stats'] },
      ...state.players.slice(1),
    ];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  // A non-numeric stat is a shape-check pass but turns score() into NaN,
  // which saveBest would then persist over a real local best — data loss,
  // not just a bad render.
  it('is false when a player’s stats holds a non-numeric value', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const players = [
      {
        ...state.players[0],
        stats: { ...state.players[0].stats, money: '100' } as unknown as Player['stats'],
      },
      ...state.players.slice(1),
    ];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  // {} passes "is an object", and Object.values({}).every(...) is vacuously
  // true on an empty array — score() would then sum over undefined keys
  // into NaN, and saveBest persists that NaN over a real local best. This is
  // the exact data-loss case the stats check exists to prevent.
  it('is false when a player’s stats is an empty object', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const players = [
      { ...state.players[0], stats: {} as unknown as Player['stats'] },
      ...state.players.slice(1),
    ];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  // Every value here is individually finite, but their sum overflows to
  // Infinity in score()'s addition — a per-value finiteness check alone
  // cannot catch this, only a magnitude bound can.
  it('is false when a player’s stats would overflow score() to Infinity', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const huge = 1.7e308;
    const players = [
      {
        ...state.players[0],
        stats: {
          money: huge,
          smart: huge,
          beauty: huge,
          art: huge,
          sport: huge,
          stress: huge,
        },
      },
      ...state.players.slice(1),
    ];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s name is missing', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const { name: _name, ...rest } = state.players[0];
    const players = [rest as unknown as Player, ...state.players.slice(1)];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  // player.name is attacker-controlled and drawn straight into the centred
  // banner — unbounded, it could be used to overrun the layout.
  it('is false when a player’s name is unreasonably long', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const players = [{ ...state.players[0], name: 'x'.repeat(25) }, ...state.players.slice(1)];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when turn is out of bounds', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), turn: 5 };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  // turn: 3 fits neither this room's players.length (2) nor SEAT_COUNT (4)
  // — an implementation bounding against SEAT_COUNT instead of
  // players.length would wrongly pass this one.
  it('is false when turn fits SEAT_COUNT but not this room’s player count', () => {
    const room = playing([0, 'cid-a'], [1, 'cid-b']);
    const state = { ...(room.state as LifeState), turn: 3 };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when turn is not an integer', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), turn: 0.5 };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['a string', '2'],
    ['fractional', 1.5],
    ['negative', -1],
    ['past the last stage', STAGES.length],
  ])('rejects a state whose stage is %s', (_what, stage) => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), stage } as unknown as LifeState;

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('accepts every real stage index', () => {
    const room = playing([0, 'cid-a']);
    for (let stage = 0; stage < STAGES.length; stage++) {
      const state = { ...(room.state as LifeState), stage };

      expect(isRenderable({ ...room, state })).toBe(true);
    }
  });

  it.each([
    ['missing', undefined],
    ['a string', '0'],
    ['fractional', 0.5],
    ['negative', -1],
    ['past the last stage', STAGES.length],
  ])('rejects a last whose advancedFrom is %s', (_what, advancedFrom) => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ advancedFrom }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('accepts a last that just advanced a stage', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ advancedFrom: 0 }) };

    expect(isRenderable({ ...room, state })).toBe(true);
  });

  // `last` drives the entire animation path; a bad field here throws from
  // inside a Phaser tween/timer callback, not a snapshot handler, which
  // stops the whole game loop rather than just the board.
  it('is false when last is present but not an object', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: 'nope' as unknown as LifeState['last'] };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.player is out of range', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ player: 9 }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.player is not an integer', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ player: 0.5 }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.roll is not a finite number', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ roll: Number.POSITIVE_INFINITY }),
    };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.from is off the board', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ from: -1 }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.to is off the board', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ to: GOAL_INDEX + 1 }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  // walk() only ever hops forward one tile at a time; from: 23, to: 0 is
  // individually in-bounds on both ends but would fly the token off the
  // board looking for a path that doesn't exist.
  it('is false when last.to is behind last.from', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ from: 5, to: 2 }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.event is present but not an object', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ event: 'nope' }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.event.effects is not an object', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ event: { label: 'x', effects: 'nope' } }),
    };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.event.effects is an array', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ event: { label: 'x', effects: [] } }),
    };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when last.event.label is missing', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ event: { effects: { money: 10 } } }),
    };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  // player.name is bounded to keep the centred banner from overrunning;
  // event.label gets drawn into the popup with no wordWrap and needs the
  // same bound.
  it('is false when last.event.label is unreasonably long', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ event: { label: 'x'.repeat(25), effects: { money: 10 } } }),
    };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is true when last.event has a well-shaped effects object', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ event: { label: 'x', effects: { money: 10 } } }),
    };

    expect(isRenderable({ ...room, state })).toBe(true);
  });

  // renderEffects draws every present value straight into the popup via
  // String(delta) — total, so a huge value cannot reopen the crash vector,
  // but it would still be drawn on every client, the same reasoning that
  // bounds player.name and event.label.
  it('is false when an effects value is not a finite number', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ event: { label: 'x', effects: { money: '1'.repeat(200000) } } }),
    };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('is false when an effects value exceeds the stat magnitude bound', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ event: { label: 'x', effects: { money: 1.7e308 } } }),
    };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  // `others` is drawn on every client exactly as `effects` is — the popup's
  // みんな line — so it carries the same bounds, but stays optional: every
  // event written before interaction events existed has no such key.
  it('is true when last.event carries a well-shaped others object', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ event: { label: 'x', effects: { money: 10 }, others: { money: -5 } } }),
    };

    expect(isRenderable({ ...room, state })).toBe(true);
  });

  it('is false when last.event.others is malformed', () => {
    const room = playing([0, 'cid-a']);
    for (const others of ['nope', [], { money: 'no' }, { money: 1.7e308 }]) {
      const state = {
        ...(room.state as LifeState),
        last: lastLike({ event: { label: 'x', effects: { money: 10 }, others } }),
      };

      expect(isRenderable({ ...room, state })).toBe(false);
    }
  });

  // The other `true` fixtures above build a synthetic `last.event` by hand.
  // This one carries a real entry from a stage's own event pool, drawn the
  // same way LifeScene's own reduce() draws one — the assertion a future
  // tightening of label, effects, or the to >= from rule could otherwise
  // silently break against genuine board data.
  it('is true for a real applySpin state carrying a genuine event', () => {
    const room = applySpin(playing([0, 'cid-a'], [1, 'cid-b']), {
      type: 'spin',
      roll: 1,
      draw: 0,
    });

    expect(room.state?.last?.event).not.toBeNull();
    expect(isRenderable(room)).toBe(true);
  });

  it('is false in the lobby', () => {
    expect(isRenderable(createRoom())).toBe(false);
  });

  // isRenderable's own doc comment promises totality: it must never throw,
  // whatever it is handed, since it exists specifically to catch untrusted
  // data that has already slipped past every other check.
  it('is total: does not throw when handed null', () => {
    expect(() => isRenderable(null as unknown as Room)).not.toThrow();
    expect(isRenderable(null as unknown as Room)).toBe(false);
  });
});

/** A match with two seats claimed, one turn already taken. */
function spun(): Room {
  return applySpin(playing([0, 'a'], [1, 'b']), { type: 'spin', roll: 3, draw: 0.5 });
}

/** The clientId of whoever threw the dice in `room`. */
function thrower(room: Room): string {
  return room.owners[(room.state as LifeState).last?.player ?? 0];
}

describe('canAdvance', () => {
  it('lets the player who threw the dice advance the popup', () => {
    const room = spun();

    expect(canAdvance(room, thrower(room))).toBe(true);
  });

  // `turn` has already moved on by the time the popup is up, so the thrower
  // is precisely the player `isMyTurn` answers false for. The two predicates
  // must not be confused.
  it('does not let the next player advance it', () => {
    const room = spun();
    const next = room.owners[(room.state as LifeState).turn];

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

    expect((closed.state as LifeState).last?.step).toBe(2);
    expect(canAdvance(closed, thrower(room))).toBe(false);
  });

  it('refuses in a lobby', () => {
    expect(canAdvance(createRoom(), 'anyone')).toBe(false);
  });

  it('refuses before anyone has moved', () => {
    expect(canAdvance(playing([0, 'a'], [1, 'b']), 'a')).toBe(false);
  });

  // The whole point of routing through revealStep: a log with no `step` was
  // minted by a client whose bundle predates `advance` entirely. It already
  // dismissed its own popup locally and will never write one, so nobody —
  // not even the player `owners` names as the thrower — may advance it.
  // Granting the thrower a button here would open a synced popup that only
  // this one client, which never asked for it, could ever close.
  it('refuses a legacy log with no step, even for the thrower', () => {
    const room = spun();
    const state = room.state as LifeState;
    const legacy = { ...room, state: { ...state, last: lastLike({ player: state.last?.player }) } };

    expect(canAdvance(legacy, thrower(room))).toBe(false);
  });
});

describe('applyAdvance', () => {
  it('walks the popup forward', () => {
    expect((applyAdvance(spun()).state as LifeState).last?.step).toBe(1);
  });

  it('leaves a lobby alone', () => {
    const lobby = createRoom();

    expect(applyAdvance(lobby)).toEqual(lobby);
  });

  // Same reason applySpin normalises: a match opened by a client from before
  // `names` existed would otherwise be unwritable from here on.
  it('normalises names, like applySpin', () => {
    const room = { ...spun(), names: undefined as unknown as (string | null)[] };

    expect(applyAdvance(room).names).toHaveLength(SEAT_COUNT);
  });
});

describe('isRenderable and the reveal step', () => {
  function withStep(step: unknown): Room {
    const room = spun();
    const state = room.state as LifeState;
    return { ...room, state: { ...state, last: lastLike({ step }) } };
  }

  it.each([0, 1, 2])('accepts step %i', (step) => {
    expect(isRenderable(withStep(step))).toBe(true);
  });

  // A match already in progress when this ships has no `step`. Rejecting it
  // would freeze every connected client on the error banner mid-match.
  it('accepts a log written before the step existed', () => {
    const room = spun();
    const state = room.state as LifeState;

    expect(isRenderable({ ...room, state: { ...state, last: lastLike({}) } })).toBe(true);
  });

  it.each([3, -1, 1.5, '1', {}])('rejects step %p', (step) => {
    expect(isRenderable(withStep(step))).toBe(false);
  });

  // A match already under way when the step shipped has a log with no
  // `step` at all. `canAdvance` refuses that log (see below), so nobody's
  // tap ever reaches `applyAdvance` for it in practice — but `applyAdvance`
  // itself still must not poison the document with NaN if it somehow did,
  // and a legacy log reads as already-closed, so advancing it is a no-op
  // that stays renderable.
  it('stays renderable after advancing a legacy log without step', () => {
    const room = spun();
    const state = room.state as LifeState;
    const legacy = { ...room, state: { ...state, last: lastLike({}) } };

    const advanced = applyAdvance(legacy);

    expect((advanced.state as LifeState).last?.step).toBeUndefined();
    expect(isRenderable(advanced)).toBe(true);
  });
});

describe('isRenderable and the log tier', () => {
  function withTier(tier: unknown): Room {
    const room = spun();
    const state = room.state as LifeState;
    return { ...room, state: { ...state, last: lastLike({ tier }) } };
  }

  it.each(TIERS)('accepts tier %s', (tier) => {
    expect(isRenderable(withTier(tier))).toBe(true);
  });

  // Absent is legal: every log written before stress downgrades existed has
  // no tier key at all, and the scene falls back to the square's own.
  it('accepts a log written before the tier existed', () => {
    const room = spun();
    const state = room.state as LifeState;

    expect(isRenderable({ ...room, state: { ...state, last: lastLike({}) } })).toBe(true);
  });

  // A rule-legal write can put anything here, and the scene indexes
  // TIER_THEME with it on every paint — a bogus value would throw inside
  // the render path and freeze every client on this room.
  it.each(['bogus', 7, {}, null, ''])('rejects tier %p', (tier) => {
    expect(isRenderable(withTier(tier))).toBe(false);
  });
});

describe('rankPlayers', () => {
  /** The award `id` names, for an expectation that reads as one. */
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

    // P2 leads お金持ち; neither built a stat, so the other four go unhanded,
    // and のんびり ties at zero stress and falls to the lower index.
    expect(rankPlayers(state)).toEqual([
      { name: 'P2', index: 1, total: 200 + AWARD_BONUS, awards: [award('money')] },
      { name: 'P1', index: 0, total: 50 + AWARD_BONUS, awards: [award('calm')] },
    ]);
  });

  // A genuine tie pins the tie-break: ascending player index, not score order.
  // Three flat players are no longer tied — P1 would take both awards a flat
  // table has to give — so the tie is built with the bonus counted in: P1
  // takes お金持ち (all three hold START_STATS.money, and the tie falls to
  // the lowest index) and のんびり, while P2 and P3 each take one category of
  // their own and carry the 110 - 10 that makes up the difference.
  it('breaks a tie by ascending player index', () => {
    const state = stateWith(
      player('P1'),
      player('P2', { ...START_STATS, smart: 110, stress: 10 }),
      player('P3', { ...START_STATS, art: 110, stress: 10 }),
    );

    expect(rankPlayers(state).map((entry) => entry.total)).toEqual([300, 300, 300]);
    expect(rankPlayers(state).map((entry) => entry.index)).toEqual([0, 1, 2]);
  });

  // The family the run built is worth something at the line, like the real
  // 人生ゲーム's pegs: CHILD_BONUS per child, on top of the six stats.
  it('credits each child on top of the stats', () => {
    const parent = { ...player('P1'), partner: 'married' as const, children: 2 };
    const state = stateWith(parent, player('P2', { ...START_STATS, money: 150 }));

    // P1's two children take にぎやかな家族, and the zero stress both carry
    // hands のんびり to the lower index as well.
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

  // The other half of what the awards are for: a life that lost the ranking
  // on the six stats can still win a category and leave with something.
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

  // A document from before romance existed has no `children` key at all.
  it('ranks a legacy player as childless rather than throwing', () => {
    const { partner: _partner, children: _children, ...legacy } = player('P1');
    const state = stateWith(legacy as unknown as Player);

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

  // A document written before names existed still has to read.
  it('is null when the document has no names array at all', () => {
    const room = { ...createRoom(), names: undefined } as unknown as Room;

    expect(nameAt(room, 0)).toBeNull();
  });

  it('is null for a non-string, however rule-legal', () => {
    const room = { ...createRoom(), names: [42, null, null, null] } as unknown as Room;

    expect(nameAt(room, 0)).toBeNull();
  });

  it('is null for an empty string, which would draw as a nameless row', () => {
    expect(nameAt({ ...createRoom(), names: ['', null, null, null] }, 0)).toBeNull();
  });

  // The seat row draws this straight onto the canvas; isRenderable never sees
  // it, because there is no state.players in a lobby.
  it('clamps an over-long name without splitting a surrogate pair', () => {
    const room = { ...createRoom(), names: ['\u{1F3A9}'.repeat(40), null, null, null] };
    const clamped = nameAt(room, 0) ?? '';

    expect([...clamped]).toHaveLength(24);
    expect(clamped.endsWith('\u{1F3A9}')).toBe(true);
  });
});

describe('name length', () => {
  // nameAt clamps by code point; isRenderable used to reject by UTF-16 unit.
  // A name of non-BMP characters passed the first and failed the second, so
  // the match started and then froze every client on the error screen.
  it('lets a clamped name through isRenderable', () => {
    const lobby = { ...createRoom(), names: ['\u{1F3A9}'.repeat(40), null, null, null] };
    const room = startMatch(claimSeat(lobby, 0, 'cid-a', '\u{1F3A9}'.repeat(40)));

    expect(nameAt(room, 0)).toBe('\u{1F3A9}'.repeat(24));
    expect(isRenderable(room)).toBe(true);
  });

  it('still rejects a name longer than the clamp would ever produce', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    const players = [{ ...state.players[0], name: '\u{1F3A9}'.repeat(25) }];

    expect(isRenderable({ ...room, state: { ...state, players } })).toBe(false);
  });
});

describe('seatOfPlayer', () => {
  // The point of the whole helper: player 1 of a P1+P3 room is in seat 2, so
  // their colour is P3's, not the second colour in the list.
  it('maps a player index back to the seat it came from', () => {
    const room = playing([2, 'cid-c'], [0, 'cid-a']);

    expect(seatOfPlayer(room, 0)).toBe(0);
    expect(seatOfPlayer(room, 1)).toBe(2);
  });

  it('is null for a player index nobody occupies', () => {
    expect(seatOfPlayer(playing([0, 'cid-a']), 3)).toBeNull();
  });

  // Callers fall back to the player index, so a malformed room draws in the
  // wrong colour rather than crashing the board for everyone.
  it('is null when owners names a client no seat holds', () => {
    const room = { ...playing([0, 'cid-a']), owners: ['cid-ghost'] };

    expect(seatOfPlayer(room, 0)).toBeNull();
  });

  it('is null when seats is not an array at all', () => {
    const room = { ...playing([0, 'cid-a']), seats: undefined } as unknown as Room;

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

  // The whole point: a finished match is left in the document until someone
  // presses リセット, and the lobby must stay reachable the whole time.
  it('is false once every player has reached the goal', () => {
    const room = playing([0, 'cid-a']);
    const finished = {
      ...room,
      state: { ...(room.state as LifeState), finished: true },
    };

    expect(isMatchLive(finished)).toBe(false);
  });

  // Same defensive reading as isRenderable's: this receives untrusted data
  // straight off the network. A document with no `finished` field predates
  // the flag, so it keeps the old behaviour rather than stranding its players
  // in the lobby.
  it('is true when the state carries no finished flag', () => {
    const room = playing([0, 'cid-a']);
    const legacy = {
      ...room,
      state: { ...(room.state as LifeState), finished: undefined },
    } as unknown as Room;

    expect(isMatchLive(legacy)).toBe(true);
  });

  // Only a state that says so keeps the lobby. A playing room whose state is
  // missing or malformed is still the board's business: isRenderable and its
  // notice are where a corrupt room surfaces, and routing it to the lobby
  // instead would swallow it silently.
  it('is true for a playing room with no state at all', () => {
    expect(isMatchLive({ ...createRoom(), phase: 'playing' })).toBe(true);
  });

  // The crash this guards: a document with no `state` key at all reads as
  // undefined, which the null check alone lets straight through to
  // `.finished`.
  it('is true for a playing room whose state field is missing', () => {
    const { state: _dropped, ...legacy } = { ...createRoom(), phase: 'playing' as const };

    expect(isMatchLive(legacy as unknown as Room)).toBe(true);
  });

  // Firestore rules cannot iterate state.players, so a rule-legal write can
  // still be unreadable — and `finished: true` on top of it must not let the
  // lobby quietly keep a room the board would have reported.
  it('is true for a finished match the board could not draw', () => {
    const room = playing([0, 'cid-a']);
    const broken = {
      ...room,
      state: {
        ...(room.state as LifeState),
        finished: true,
        players: [{ ...(room.state as LifeState).players[0], stats: {} }],
      },
    } as unknown as Room;

    expect(isRenderable(broken)).toBe(false);
    expect(isMatchLive(broken)).toBe(true);
  });

  // Straight off the network, so it is handed values no reducer would make.
  it('never throws on a state that is not an object', () => {
    for (const state of ['finished', 7, true, []]) {
      const garbage = { ...createRoom(), phase: 'playing', state } as unknown as Room;

      expect(() => isMatchLive(garbage)).not.toThrow();
    }
  });
});

/** A playing room whose state sits at 社会人, every choice still pending. */
function atJobStage(...claims: [number, string, string?][]): Room {
  const room = playing(...claims);
  return { ...room, state: { ...(room.state as LifeState), stage: JOB_STAGE } };
}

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
    expect(mustChooseJob(room, 'cid-z')).toBe(false); // spectator

    const chosen = applyChoose(room, 'freeter');
    expect(mustChooseJob(chosen, 'cid-a')).toBe(false); // turn moved on
    expect(mustChooseJob(chosen, 'cid-b')).toBe(true);
  });

  it('is false in the lobby and through school', () => {
    expect(mustChooseJob(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(false);
    expect(mustChooseJob(playing([0, 'cid-a']), 'cid-a')).toBe(false);
  });

  // 就職 also opens a stage early, for whoever 大学受験 turned away — the
  // same modal on the same gate, so the room-level check has to see it too.
  it('opens at 大学 for a player the exam failed, and for nobody else', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    const state = room.state as LifeState;
    const withFlag = (graduated: boolean | null): Room => ({
      ...room,
      state: {
        ...state,
        players: state.players.map((p, i) => (i === 0 ? { ...p, graduated } : p)),
      },
    });

    expect(mustChooseJob(withFlag(false), 'cid-a')).toBe(true);
    expect(mustChooseJob(withFlag(false), 'cid-b')).toBe(false); // not their turn
    expect(mustChooseJob(withFlag(true), 'cid-a')).toBe(false); // graduated
    expect(mustChooseJob(withFlag(null), 'cid-a')).toBe(false); // owes the exam
  });
});

describe('isRenderable and jobs', () => {
  const withJob = (room: Room, job: unknown): Room => ({
    ...room,
    state: {
      ...(room.state as LifeState),
      players: (room.state as LifeState).players.map((p) => ({ ...p, job }) as unknown as Player),
    },
  });

  it('accepts job null, a known id, and an absent key', () => {
    const room = playing([0, 'cid-a']);
    expect(isRenderable(withJob(room, null))).toBe(true);
    expect(isRenderable(withJob(room, 'doctor'))).toBe(true);

    // A document from before jobs existed has no `job` key at all.
    const absent = {
      ...room,
      state: {
        ...(room.state as LifeState),
        players: (room.state as LifeState).players.map((p) => {
          const { job: _job, ...rest } = p;
          return rest as unknown as Player;
        }),
      },
    };
    expect(isRenderable(absent)).toBe(true);
  });

  it('rejects an unknown or non-string job', () => {
    const room = playing([0, 'cid-a']);

    expect(isRenderable(withJob(room, 'ninja'))).toBe(false);
    expect(isRenderable(withJob(room, 3))).toBe(false);
  });

  it('accepts a choose log and rejects one naming a job that does not exist', () => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;

    const chooseLog = lastLike({ roll: 0, step: 2, job: 'freeter' });
    expect(isRenderable({ ...room, state: { ...state, last: chooseLog } })).toBe(true);

    const badLog = lastLike({ roll: 0, step: 2, job: 'ninja' });
    expect(isRenderable({ ...room, state: { ...state, last: badLog } })).toBe(false);
  });
});

/** A playing room whose state sits at 大学, every exam still pending. */
function atUniversity(...claims: [number, string, string?][]): Room {
  const room = playing(...claims);
  return { ...room, state: { ...(room.state as LifeState), stage: UNIVERSITY_STAGE } };
}

describe('isRenderable across the 大学 insertion', () => {
  // 大学 deals a job only to a player the exam turned away, and no spin is
  // allowed until the exam writes `graduated` — so a room standing on 大学
  // whose employed player has no such key must predate 大学's insertion,
  // back when this same stage index meant 社会人.
  const atUniversityHolding = (job: string | null): Room => {
    const room = atUniversity([0, 'cid-a']);
    const state = room.state as LifeState;
    return {
      ...room,
      state: { ...state, players: state.players.map((p) => ({ ...p, job })) },
    };
  };

  it('accepts 大学 while nobody holds a job', () => {
    expect(isRenderable(atUniversityHolding(null))).toBe(true);
  });

  it('rejects 大学 held by a job with no graduated key — a pre-大学 社会人 room', () => {
    const legacy = atUniversityHolding('freeter');
    const state = legacy.state as LifeState;
    const stripped = {
      ...legacy,
      state: {
        ...state,
        players: state.players.map(({ graduated: _drop, ...rest }) => rest),
      },
    } as Room;

    expect(isRenderable(stripped)).toBe(false);
  });

  // A client running the bundle from before 大学 sees a real 大学 room as
  // 社会人 and may write a job into it. That must not brick the room for
  // everyone else: its `chooseJob` spreads `...p`, so `graduated` survives as
  // a present null, which is what tells it apart from a genuine legacy room.
  it('accepts 大学 whose job came from an out-of-date client, keeping the match alive', () => {
    expect(isRenderable(atUniversityHolding('freeter'))).toBe(true);
  });

  // The same job at 社会人 is ordinary, not a legacy marker.
  it('still accepts a job at 社会人', () => {
    const room = atJobStage([0, 'cid-a']);
    const state = room.state as LifeState;
    const employed = {
      ...room,
      state: { ...state, players: state.players.map((p) => ({ ...p, job: 'freeter' })) },
    };

    expect(isRenderable(employed)).toBe(true);
  });
});

describe('mustExamNow', () => {
  it('asks only the turn player', () => {
    const room = atUniversity([0, 'cid-a'], [1, 'cid-b']);
    expect(mustExamNow(room, 'cid-a')).toBe(true);
    expect(mustExamNow(room, 'cid-b')).toBe(false);
    expect(mustExamNow(room, 'cid-z')).toBe(false); // spectator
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

describe('isRenderable with a degree', () => {
  const withPlayer = (patch: object): Room => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    return {
      ...room,
      state: { ...state, players: [{ ...state.players[0], ...patch }] },
    };
  };

  it.each([[undefined], [null], [true], [false]])('accepts a graduated of %p', (graduated) => {
    expect(isRenderable(withPlayer({ graduated }))).toBe(true);
  });

  it.each([['yes'], [1], [{}], [[]]])('rejects a graduated of %p', (graduated) => {
    expect(isRenderable(withPlayer({ graduated }))).toBe(false);
  });
});

describe('isRenderable and the family', () => {
  const withPlayer = (patch: object): Room => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    return {
      ...room,
      state: { ...state, players: [{ ...state.players[0], ...patch }] },
    };
  };

  // Absent is a document from before romance existed; the rest are the three
  // standings the reducer writes.
  it.each([[undefined], ['none'], ['dating'], ['married']])(
    'accepts a partner of %p',
    (partner) => {
      expect(isRenderable(withPlayer({ partner }))).toBe(true);
    },
  );

  it.each([['sweetheart'], [7], [null], [{}]])('rejects a partner of %p', (partner) => {
    expect(isRenderable(withPlayer({ partner }))).toBe(false);
  });

  it.each([[undefined], [0], [3]])('accepts a children of %p', (children) => {
    expect(isRenderable(withPlayer({ children }))).toBe(true);
  });

  // The scene repeats a 👶 per child and rankPlayers multiplies the count,
  // so a rule-legal write must not smuggle in an absurd or non-integer one.
  it.each([[-1], [1.5], ['twins'], [null], [1e6]])('rejects a children of %p', (children) => {
    expect(isRenderable(withPlayer({ children }))).toBe(false);
  });
});

describe('isRenderable with an exam log', () => {
  const withLog = (exam: unknown): Room => {
    const room = playing([0, 'cid-a']);
    const state = room.state as LifeState;
    return {
      ...room,
      state: {
        ...state,
        last: {
          player: 0,
          roll: 0,
          from: 0,
          to: 0,
          event: null,
          advancedFrom: null,
          step: 2,
          exam,
        } as unknown as TurnLog,
      },
    };
  };

  it('accepts a well-formed throw', () => {
    expect(isRenderable(withLog({ roll: 4, required: 3, passed: true }))).toBe(true);
  });

  it.each([[undefined], [null]])('accepts an absent exam of %p', (exam) => {
    expect(isRenderable(withLog(exam))).toBe(true);
  });

  it.each([
    [{ roll: 0, required: 3, passed: true }],
    [{ roll: 7, required: 3, passed: true }],
    [{ roll: 1.5, required: 3, passed: true }],
    [{ roll: 4, required: 0, passed: true }],
    [{ roll: 4, required: 7, passed: true }],
    [{ roll: 4, required: 3, passed: 'yes' }],
    [{ roll: 4, required: 3 }],
    [{ required: 3, passed: true }],
    ['exam'],
    [42],
  ])('rejects a malformed exam of %p', (exam) => {
    expect(isRenderable(withLog(exam))).toBe(false);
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
    expect(canUseCards(base, 'cid-a')).toBe(true); // START_STATS covers stage 0's price
    expect(canUseCards(base, 'cid-b')).toBe(false); // not their turn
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

describe('isRenderable over card fields', () => {
  const withPlayer = (fields: Record<string, unknown>): Room => {
    const room = playing([0, 'cid-a']);
    return {
      ...room,
      state: room.state && {
        ...room.state,
        players: room.state.players.map((p) => ({ ...p, ...fields })),
      },
    } as Room;
  };

  it('accepts absence (legacy) and well-shaped card fields', () => {
    expect(isRenderable(playing([0, 'cid-a']))).toBe(true);
    expect(isRenderable(withPlayer({ cards: ['boots', 'charm'] }))).toBe(true);
    expect(isRenderable(withPlayer({ rollDelta: 3, forcedRoll: 1, shield: true }))).toBe(true);
  });

  it('rejects malformed hands', () => {
    expect(isRenderable(withPlayer({ cards: 'nope' }))).toBe(false);
    expect(isRenderable(withPlayer({ cards: ['ninja'] }))).toBe(false);
    expect(isRenderable(withPlayer({ cards: ['boots', 'boots', 'boots', 'boots'] }))).toBe(false);
  });

  it('rejects malformed modifiers', () => {
    expect(isRenderable(withPlayer({ rollDelta: Number.NaN }))).toBe(false);
    expect(isRenderable(withPlayer({ forcedRoll: 9 }))).toBe(false);
    expect(isRenderable(withPlayer({ shield: 'yes' }))).toBe(false);
  });

  // A fractional rollDelta is otherwise finite and inside the magnitude
  // bound, so it would slip past every other check here — and then feed
  // straight into the next spin's `Math.max(1, roll + rollDelta)`, landing
  // on a fractional board index. See rollDeltaOf's own integer guard for
  // the matching fix on the cards.ts side.
  it('rejects a fractional rollDelta, still accepts an integer one', () => {
    expect(isRenderable(withPlayer({ rollDelta: 0.5 }))).toBe(false);
    expect(isRenderable(withPlayer({ rollDelta: -2.5 }))).toBe(false);
    expect(isRenderable(withPlayer({ rollDelta: 3 }))).toBe(true);
    expect(isRenderable(withPlayer({ rollDelta: 0 }))).toBe(true);
  });

  // MAX_STAT_MAGNITUDE (1e9) used to be this field's bound, but a forged
  // rollDelta sitting right at it still passes every other check — and
  // then playCard's boots branch mints `+ 3` on top, exceeding it, so
  // every client rejects the successor and the room wedges. An accepted
  // rollDelta has to stay one the reducer can still add 3 to and have
  // accepted, so the bound is MAX_ROLL_DELTA now, not the stat ceiling.
  it('rejects a rollDelta at the old stat ceiling, accepts one at the real bound', () => {
    expect(isRenderable(withPlayer({ rollDelta: 1e9 }))).toBe(false);
    expect(isRenderable(withPlayer({ rollDelta: -1e9 }))).toBe(false);
    expect(isRenderable(withPlayer({ rollDelta: MAX_ROLL_DELTA }))).toBe(true);
    expect(isRenderable(withPlayer({ rollDelta: -MAX_ROLL_DELTA }))).toBe(true);
    expect(isRenderable(withPlayer({ rollDelta: MAX_ROLL_DELTA + 1 }))).toBe(false);
  });

  it('bounds the play and buy log keys', () => {
    const room = playing([0, 'cid-a']);
    const withLast = (overrides: Record<string, unknown>): Room =>
      ({
        ...room,
        state: room.state && { ...room.state, last: lastLike(overrides) },
      }) as Room;

    expect(isRenderable(withLast({ card: { id: 'boots', left: 1 } }))).toBe(true);
    expect(isRenderable(withLast({ card: { id: 'mischief', target: 0, left: 0 } }))).toBe(true);
    expect(isRenderable(withLast({ bought: 'charm' }))).toBe(true);
    expect(isRenderable(withLast({ shielded: true }))).toBe(true);
    expect(isRenderable(withLast({ handFull: true }))).toBe(true);
    expect(isRenderable(withLast({ paid: 120 }))).toBe(true);
    expect(isRenderable(withLast({ paid: 0 }))).toBe(true);

    expect(isRenderable(withLast({ card: { id: 'ninja', left: 0 } }))).toBe(false);
    expect(isRenderable(withLast({ card: { id: 'boots', left: 99 } }))).toBe(false);
    expect(isRenderable(withLast({ card: { id: 'mischief', target: 5, left: 0 } }))).toBe(false);
    expect(isRenderable(withLast({ bought: 'ninja' }))).toBe(false);
    expect(isRenderable(withLast({ shielded: 'yes' }))).toBe(false);
    expect(isRenderable(withLast({ handFull: 'yes' }))).toBe(false);
    // The salary the splash prints: a whole, non-negative magnitude bounded
    // like every other number that reaches the screen.
    expect(isRenderable(withLast({ paid: -1 }))).toBe(false);
    expect(isRenderable(withLast({ paid: 1.5 }))).toBe(false);
    expect(isRenderable(withLast({ paid: '120' }))).toBe(false);
    expect(isRenderable(withLast({ paid: MAX_STAT_MAGNITUDE + 1 }))).toBe(false);
  });
});

describe('isRenderable and seq', () => {
  it('accepts a state with no seq at all — a document from before this field existed', () => {
    const room = playing([0, 'cid-a']);
    const { seq: _seq, ...rest } = room.state as LifeState;
    const state = rest as unknown as LifeState;

    expect(isRenderable({ ...room, state })).toBe(true);
  });

  it('accepts a well-shaped seq on both state and last', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), seq: 3, last: lastLike({ seq: 3 }) };

    expect(isRenderable({ ...room, state })).toBe(true);
  });

  it('accepts last with no seq while state carries one', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), seq: 3, last: lastLike({}) };

    expect(isRenderable({ ...room, state })).toBe(true);
  });

  it.each([-1, 1.5, '1', {}, Number.NaN])('rejects a state.seq of %p', (seq) => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), seq } as unknown as LifeState;

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it.each([-1, 1.5, '1', {}, Number.NaN])('rejects a last.seq of %p', (seq) => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), last: lastLike({ seq }) };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  // MAX_SAFE_INTEGER passes every check above — it is a non-negative safe
  // integer — but every log-minting action computes `seq + 1`, which is no
  // longer safe. An accepted state has to stay one the reducer can advance,
  // so the ceiling sits one below the ordinary bound, on both fields.
  it('rejects a state.seq of MAX_SAFE_INTEGER — its +1 would not be safe', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), seq: Number.MAX_SAFE_INTEGER };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('rejects a last.seq of MAX_SAFE_INTEGER, for the same reason', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...(room.state as LifeState),
      last: lastLike({ seq: Number.MAX_SAFE_INTEGER }),
    };

    expect(isRenderable({ ...room, state })).toBe(false);
  });

  it('still accepts a large-but-incrementable seq, on both state and last', () => {
    const room = playing([0, 'cid-a']);
    const near = Number.MAX_SAFE_INTEGER - 1;
    const state = { ...(room.state as LifeState), seq: near, last: lastLike({ seq: near }) };

    expect(isRenderable({ ...room, state })).toBe(true);
  });

  // Finding 1's fix: reduce now wraps the top seq value to 0 rather than
  // incrementing past it, so isRenderable's accepted range — [0, SEQ_CEILING)
  // — is exactly what the reducer can produce, top value included, with no
  // headroom held back for a `+ 1` that no longer happens raw.
  it('accepts every value in [0, SEQ_CEILING), including the top the reducer can mint', () => {
    const room = playing([0, 'cid-a']);
    const top = SEQ_CEILING - 1;
    const state = { ...(room.state as LifeState), seq: top, last: lastLike({ seq: top }) };

    expect(isRenderable({ ...room, state })).toBe(true);
  });

  // A real reducer-produced successor of the top value, via applySpin rather
  // than a hand-built fixture: the wrap actually happens, and the room that
  // results is one every client still accepts.
  it('accepts the actual wrapped successor a spin produces at the top of the range', () => {
    const room = playing([0, 'cid-a']);
    const atTop = { ...room, state: { ...(room.state as LifeState), seq: SEQ_CEILING - 1 } };

    const wrapped = applySpin(atTop, { type: 'spin', roll: 3, draw: 0.5 });

    expect(wrapped.state?.seq).toBe(0);
    expect(isRenderable(wrapped)).toBe(true);
  });

  // Still rejected: a seq at or past the ceiling is not one the reducer's
  // wrap can ever produce, so it can only come from a forged document.
  it('still rejects a genuinely out-of-range seq at SEQ_CEILING itself', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...(room.state as LifeState), seq: SEQ_CEILING };

    expect(isRenderable({ ...room, state })).toBe(false);
  });
});

describe('rest through the room', () => {
  /** A live match whose turn player is carrying `stress`. */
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
    expect(canRestNow(room, 'cid-b')).toBe(false); // not their turn
    expect(canRestNow(room, 'cid-nobody')).toBe(false);
  });

  it('holds やすむ back below the threshold', () => {
    expect(canRestNow(stressed(REST_STRESS_MIN - 1), 'cid-a')).toBe(false);
  });
});

describe('isRenderable with a rest log', () => {
  const withRest = (rest: unknown): Room => {
    const room = playing([0, 'cid-a']);
    return {
      ...room,
      state: room.state && { ...room.state, last: lastLike({ roll: 0, rest }) },
    } as Room;
  };

  it('accepts the relief a rest actually mints', () => {
    expect(isRenderable(withRest({ stress: restRelief(0) }))).toBe(true);
  });

  // The splash draws this number on every client, so it carries the same
  // bounds as every other value that reaches the screen.
  it('rejects a malformed relief', () => {
    expect(isRenderable(withRest('nope'))).toBe(false);
    expect(isRenderable(withRest({}))).toBe(false);
    expect(isRenderable(withRest({ stress: -1 }))).toBe(false);
    expect(isRenderable(withRest({ stress: 1.5 }))).toBe(false);
    expect(isRenderable(withRest({ stress: Number.NaN }))).toBe(false);
    expect(isRenderable(withRest({ stress: MAX_STAT_MAGNITUDE + 1 }))).toBe(false);
  });
});

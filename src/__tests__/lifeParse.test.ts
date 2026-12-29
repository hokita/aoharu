import {
  applyChoose,
  applyExam,
  applySpin,
  createRoom,
  GOAL_INDEX,
  isRenderable,
  parseEvent,
  parseLifeState,
  parsePlayer,
  parseRoom,
  parseTurnLog,
  SEAT_COUNT,
  STAGES,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { lastLike, liveState, playing, renders } from './support/roomFixtures';

describe('parseRoom, normalizing the document around the match', () => {
  it('answers null for anything that is not a document', () => {
    expect([null, undefined, 'room', 7, []].map(parseRoom)).toEqual([null, null, null, null, null]);
  });

  it('reads a non-string name as an empty slot', () => {
    expect(parseRoom({ ...createRoom(), names: [42, null, null, null] })).toEqual(createRoom());
  });

  it('clamps names and pads every seat list to four', () => {
    const long = 'あ'.repeat(30);
    const room = parseRoom({ ...createRoom(), seats: ['cid-a'], names: [long] });

    expect(room?.seats).toEqual(['cid-a', null, null, null]);
    expect(room?.names).toEqual(['あ'.repeat(24), null, null, null]);
  });

  it('keeps the version of a room whose match it cannot read, so リセット can still write over it', () => {
    const room = parseRoom({ ...playing([0, 'cid-a']), state: 'x', version: 7 });

    expect(room).toMatchObject({ phase: 'playing', state: null, version: 7 });
    expect(room !== null && isRenderable(room)).toBe(false);
  });

  it('reads an unknown phase as a match it cannot draw', () => {
    expect(parseRoom({ ...createRoom(), phase: 'paused' })).toMatchObject({
      phase: 'playing',
      state: null,
    });
  });

  it('keeps owner slots in place, reading a non-string owner as nobody', () => {
    const room = playing([0, 'cid-a'], [1, 'cid-b']);

    expect(parseRoom({ ...room, owners: ['cid-a', 7] })?.owners).toEqual(['cid-a', '']);
  });

  it('reads a missing or non-integer version as 0', () => {
    expect(parseRoom({ ...createRoom(), version: 'one' })?.version).toBe(0);
  });
});

describe('parseLifeState', () => {
  const stored = () => liveState(playing([0, 'cid-a']));

  it('fills in seq and finished on a match written before they existed', () => {
    const { seq: _seq, finished: _finished, ...legacy } = stored();

    expect(parseLifeState(legacy, 1)).toMatchObject({ seq: 0, finished: false });
  });

  it('keeps a stored seq and finished flag', () => {
    expect(parseLifeState({ ...stored(), seq: 5, finished: true }, 1)).toMatchObject({
      seq: 5,
      finished: true,
    });
  });

  it('wants exactly one player per owner', () => {
    expect(parseLifeState(stored(), 1)).not.toBeNull();
    expect(parseLifeState(stored(), 2)).toBeNull();
  });
});

describe('parseTurnLog', () => {
  const log = { player: 0, roll: 1, from: 0, to: 1, event: null, advancedFrom: null };

  it('reads a log written before the reveal step as closed (2)', () => {
    expect(parseTurnLog(log, 1)?.step).toBe(2);
  });

  it.each([0, 2])('keeps a stored step %i', (step) => {
    expect(parseTurnLog({ ...log, step }, 1)?.step).toBe(step);
  });

  it('reads a stored step 1 from the two-tap reveal as open', () => {
    expect(parseTurnLog({ ...log, step: 1 }, 1)?.step).toBe(0);
  });

  it.each([null, 'nope', 3, {}, []])('refuses %p', (data) => {
    expect(parseTurnLog(data, 1)).toBeNull();
  });

  it.each([3, -1, 1.5, '1'])('refuses step %p', (step) => {
    expect(parseTurnLog({ ...log, step }, 1)).toBeNull();
  });

  it('refuses a player outside the table', () => {
    expect(parseTurnLog({ ...log, player: 1 }, 1)).toBeNull();
  });
});

describe('parsePlayer and parseEvent', () => {
  const stored = () => liveState(playing([0, 'cid-a'])).players[0];

  it('accepts a player written before romance and cards existed', () => {
    const { partner: _p, children: _c, cards: _cards, ...legacy } = stored();

    expect(parsePlayer(legacy)).toEqual(legacy);
  });

  it('refuses a player with a partner it does not know, or one wrapped in a list', () => {
    expect(parsePlayer({ ...stored(), partner: 'engaged' })).toBeNull();
    expect(parsePlayer({ ...stored(), partner: ['none'] })).toBeNull();
  });

  it('accepts an event with others, and refuses one whose label is empty', () => {
    expect(parseEvent({ label: 'x', effects: { money: 1 }, others: { stress: 2 } })).not.toBeNull();
    expect(parseEvent({ label: '', effects: {} })).toBeNull();
  });
});

describe('parseRoom', () => {
  it('is true for a genuine room fresh from startMatch', () => {
    expect(renders(playing([0, 'cid-a'], [1, 'cid-b']))).toBe(true);
  });

  it('is true for a full four-player room', () => {
    expect(renders(playing([0, 'a'], [1, 'b'], [2, 'c'], [3, 'd']))).toBe(true);
  });

  it('is true once the match has finished', () => {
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

    expect(renders(room)).toBe(true);
  });

  it('is false with an empty object as state', () => {
    const room = { ...playing([0, 'cid-a']), state: {} };

    expect(renders(room)).toBe(false);
  });

  it('is false when state.players is missing', () => {
    const room = playing([0, 'cid-a']);
    const { players: _players, ...rest } = liveState(room);
    const state = rest;

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when players is empty', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), players: [] };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when players is longer than SEAT_COUNT', () => {
    const room = playing([0, 'cid-a']);
    const base = liveState(room).players[0];
    const state = {
      ...liveState(room),
      players: Array.from({ length: SEAT_COUNT + 1 }, () => base),
      turn: 0,
    };
    const owners = Array.from({ length: SEAT_COUNT + 1 }, () => 'cid-a');

    expect(renders({ ...room, state, owners })).toBe(false);
  });

  it('is false when owners.length does not match players.length', () => {
    const room = playing([0, 'cid-a'], [1, 'cid-b']);

    expect(renders({ ...room, owners: [...room.owners, 'cid-c'] })).toBe(false);
  });

  it('is false when a player is missing position', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const { position: _position, ...rest } = state.players[0];
    const players = [rest, ...state.players.slice(1)];

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s position is off the board', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const players = [{ ...state.players[0], position: GOAL_INDEX + 1 }, ...state.players.slice(1)];

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s position is not an integer', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const players = [{ ...state.players[0], position: 1.5 }, ...state.players.slice(1)];

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s stats is not an object', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const players = [{ ...state.players[0], stats: 'nope' }, ...state.players.slice(1)];

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s stats holds a non-numeric value', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const players = [
      {
        ...state.players[0],
        stats: { ...state.players[0].stats, money: '100' },
      },
      ...state.players.slice(1),
    ];

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s stats is an empty object', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const players = [{ ...state.players[0], stats: {} }, ...state.players.slice(1)];

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s stats would overflow score() to Infinity', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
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

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s name is missing', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const { name: _name, ...rest } = state.players[0];
    const players = [rest, ...state.players.slice(1)];

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when a player’s name is unreasonably long', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    const players = [{ ...state.players[0], name: 'x'.repeat(25) }, ...state.players.slice(1)];

    expect(renders({ ...room, state: { ...state, players } })).toBe(false);
  });

  it('is false when turn is out of bounds', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), turn: 5 };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when turn fits SEAT_COUNT but not this room’s player count', () => {
    const room = playing([0, 'cid-a'], [1, 'cid-b']);
    const state = { ...liveState(room), turn: 3 };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when turn is not an integer', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), turn: 0.5 };

    expect(renders({ ...room, state })).toBe(false);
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
    const state = { ...liveState(room), stage };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('accepts every real stage index', () => {
    const room = playing([0, 'cid-a']);
    for (let stage = 0; stage < STAGES.length; stage++) {
      const state = { ...liveState(room), stage };

      expect(renders({ ...room, state })).toBe(true);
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
    const state = { ...liveState(room), last: lastLike({ advancedFrom }) };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('accepts a last that just advanced a stage', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: lastLike({ advancedFrom: 0 }) };

    expect(renders({ ...room, state })).toBe(true);
  });
});

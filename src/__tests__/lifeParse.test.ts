import { describe, expect, it } from 'vitest';

import { GOAL_INDEX, restRelief, STAGES, TIERS } from '../core/life/board';
import { MAX_ROLL_DELTA } from '../core/life/cards';
import {
  parseEvent,
  parseLifeState,
  parsePlayer,
  parseRoom,
  parseTurnLog,
} from '../core/life/parse';
import {
  applyAdvance,
  applyChoose,
  applyExam,
  applySpin,
  createRoom,
  isRenderable,
  type Room,
  SEAT_COUNT,
} from '../core/life/room';
import { SEQ_CEILING } from '../core/life/state';
import { MAX_STAT_MAGNITUDE } from '../core/life/stats';
import {
  atJobStage,
  atUniversity,
  lastLike,
  liveState,
  parsedRoom,
  playing,
  spun,
} from './support/roomFixtures';

function renders(data: unknown): boolean {
  const room = parseRoom(data);
  return room !== null && isRenderable(room);
}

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

  it.each([0, 1, 2])('keeps a stored step %i', (step) => {
    expect(parseTurnLog({ ...log, step }, 1)?.step).toBe(step);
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
      const spun = applySpin(room, { type: 'spin', roll: 6, draw: 0 });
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

  it('is false when last is present but not an object', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: 'nope' };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.player is out of range', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: lastLike({ player: 9 }) };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.player is not an integer', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: lastLike({ player: 0.5 }) };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.roll is not a finite number', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ roll: Number.POSITIVE_INFINITY }),
    };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.from is off the board', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: lastLike({ from: -1 }) };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.to is off the board', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: lastLike({ to: GOAL_INDEX + 1 }) };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.to is behind last.from', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: lastLike({ from: 5, to: 2 }) };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.event is present but not an object', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: lastLike({ event: 'nope' }) };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.event.effects is not an object', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ event: { label: 'x', effects: 'nope' } }),
    };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.event.effects is an array', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ event: { label: 'x', effects: [] } }),
    };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.event.label is missing', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ event: { effects: { money: 10 } } }),
    };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when last.event.label is unreasonably long', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ event: { label: 'x'.repeat(25), effects: { money: 10 } } }),
    };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is true when last.event has a well-shaped effects object', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ event: { label: 'x', effects: { money: 10 } } }),
    };

    expect(renders({ ...room, state })).toBe(true);
  });

  it('is false when an effects value is not a finite number', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ event: { label: 'x', effects: { money: '1'.repeat(200000) } } }),
    };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is false when an effects value exceeds the stat magnitude bound', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ event: { label: 'x', effects: { money: 1.7e308 } } }),
    };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('is true when last.event carries a well-shaped others object', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ event: { label: 'x', effects: { money: 10 }, others: { money: -5 } } }),
    };

    expect(renders({ ...room, state })).toBe(true);
  });

  it('is false when last.event.others is malformed', () => {
    const room = playing([0, 'cid-a']);
    for (const others of ['nope', [], { money: 'no' }, { money: 1.7e308 }]) {
      const state = {
        ...liveState(room),
        last: lastLike({ event: { label: 'x', effects: { money: 10 }, others } }),
      };

      expect(renders({ ...room, state })).toBe(false);
    }
  });

  it('is true for a real applySpin state carrying a genuine event', () => {
    const room = applySpin(playing([0, 'cid-a'], [1, 'cid-b']), {
      type: 'spin',
      roll: 1,
      draw: 0,
    });

    expect(room.state?.last?.event).not.toBeNull();
    expect(renders(room)).toBe(true);
  });

  it('is false in the lobby', () => {
    expect(renders(createRoom())).toBe(false);
  });

  it('is total: does not throw when handed null', () => {
    expect(() => renders(null)).not.toThrow();
    expect(renders(null)).toBe(false);
  });
});

describe('parseRoom and the reveal step', () => {
  function withStep(step: unknown): Record<string, unknown> {
    const room = spun();
    const state = liveState(room);
    return { ...room, state: { ...state, last: lastLike({ step }) } };
  }

  it.each([0, 1, 2])('accepts step %i', (step) => {
    expect(renders(withStep(step))).toBe(true);
  });

  it('accepts a log written before the step existed', () => {
    const room = spun();
    const state = liveState(room);

    expect(renders({ ...room, state: { ...state, last: lastLike({}) } })).toBe(true);
  });

  it.each([3, -1, 1.5, '1', {}])('rejects step %p', (step) => {
    expect(renders(withStep(step))).toBe(false);
  });

  it('stays renderable after advancing a legacy log without step', () => {
    const room = spun();
    const state = liveState(room);
    const legacy = parsedRoom({ ...room, state: { ...state, last: lastLike({}) } });

    const advanced = applyAdvance(legacy);

    expect(liveState(advanced).last?.step).toBe(2);
    expect(renders(advanced)).toBe(true);
  });
});

describe('parseRoom and the log tier', () => {
  function withTier(tier: unknown): Record<string, unknown> {
    const room = spun();
    const state = liveState(room);
    return { ...room, state: { ...state, last: lastLike({ tier }) } };
  }

  it.each(TIERS)('accepts tier %s', (tier) => {
    expect(renders(withTier(tier))).toBe(true);
  });

  it('accepts a log written before the tier existed', () => {
    const room = spun();
    const state = liveState(room);

    expect(renders({ ...room, state: { ...state, last: lastLike({}) } })).toBe(true);
  });

  it.each(['bogus', 7, {}, null, ''])('rejects tier %p', (tier) => {
    expect(renders(withTier(tier))).toBe(false);
  });
});

describe('parseRoom and jobs', () => {
  const withJob = (room: Room, job: unknown): Record<string, unknown> => ({
    ...room,
    state: {
      ...liveState(room),
      players: liveState(room).players.map((p) => ({ ...p, job })),
    },
  });

  it('accepts job null, a known id, and an absent key', () => {
    const room = playing([0, 'cid-a']);
    expect(renders(withJob(room, null))).toBe(true);
    expect(renders(withJob(room, 'doctor'))).toBe(true);

    const absent = {
      ...room,
      state: {
        ...liveState(room),
        players: liveState(room).players.map((p) => {
          const { job: _job, ...rest } = p;
          return rest;
        }),
      },
    };
    expect(renders(absent)).toBe(true);
  });

  it('rejects an unknown or non-string job', () => {
    const room = playing([0, 'cid-a']);

    expect(renders(withJob(room, 'ninja'))).toBe(false);
    expect(renders(withJob(room, 3))).toBe(false);
  });

  it('accepts a choose log and rejects one naming a job that does not exist', () => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);

    const chooseLog = lastLike({ roll: 0, step: 2, job: 'freeter' });
    expect(renders({ ...room, state: { ...state, last: chooseLog } })).toBe(true);

    const badLog = lastLike({ roll: 0, step: 2, job: 'ninja' });
    expect(renders({ ...room, state: { ...state, last: badLog } })).toBe(false);
  });
});

describe('parseRoom across the 大学 insertion', () => {
  const atUniversityHolding = (job: string | null): Room => {
    const room = atUniversity([0, 'cid-a']);
    const state = liveState(room);
    return {
      ...room,
      state: { ...state, players: state.players.map((p) => ({ ...p, job })) },
    };
  };

  it('accepts 大学 while nobody holds a job', () => {
    expect(renders(atUniversityHolding(null))).toBe(true);
  });

  it('rejects 大学 held by a job with no graduated key — a pre-大学 社会人 room', () => {
    const legacy = atUniversityHolding('freeter');
    const state = liveState(legacy);
    const stripped = {
      ...legacy,
      state: {
        ...state,
        players: state.players.map(({ graduated: _drop, ...rest }) => rest),
      },
    };

    expect(renders(stripped)).toBe(false);
  });

  it('accepts 大学 whose job came from an out-of-date client, keeping the match alive', () => {
    expect(renders(atUniversityHolding('freeter'))).toBe(true);
  });

  it('still accepts a job at 社会人', () => {
    const room = atJobStage([0, 'cid-a']);
    const state = liveState(room);
    const employed = {
      ...room,
      state: { ...state, players: state.players.map((p) => ({ ...p, job: 'freeter' })) },
    };

    expect(renders(employed)).toBe(true);
  });
});

describe('parseRoom with a degree', () => {
  const withPlayer = (patch: object): Record<string, unknown> => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    return {
      ...room,
      state: { ...state, players: [{ ...state.players[0], ...patch }] },
    };
  };

  it.each([[undefined], [null], [true], [false]])('accepts a graduated of %p', (graduated) => {
    expect(renders(withPlayer({ graduated }))).toBe(true);
  });

  it.each([['yes'], [1], [{}], [[]]])('rejects a graduated of %p', (graduated) => {
    expect(renders(withPlayer({ graduated }))).toBe(false);
  });
});

describe('parseRoom and the family', () => {
  const withPlayer = (patch: object): Record<string, unknown> => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
    return {
      ...room,
      state: { ...state, players: [{ ...state.players[0], ...patch }] },
    };
  };

  it.each([[undefined], ['none'], ['dating'], ['married']])(
    'accepts a partner of %p',
    (partner) => {
      expect(renders(withPlayer({ partner }))).toBe(true);
    },
  );

  it.each([['sweetheart'], [7], [null], [{}]])('rejects a partner of %p', (partner) => {
    expect(renders(withPlayer({ partner }))).toBe(false);
  });

  it.each([[undefined], [0], [3]])('accepts a children of %p', (children) => {
    expect(renders(withPlayer({ children }))).toBe(true);
  });

  it.each([[-1], [1.5], ['twins'], [null], [1e6]])('rejects a children of %p', (children) => {
    expect(renders(withPlayer({ children }))).toBe(false);
  });
});

describe('parseRoom with an exam log', () => {
  const withLog = (exam: unknown): Record<string, unknown> => {
    const room = playing([0, 'cid-a']);
    const state = liveState(room);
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
        },
      },
    };
  };

  it('accepts a well-formed throw', () => {
    expect(renders(withLog({ roll: 4, required: 3, passed: true }))).toBe(true);
  });

  it.each([[undefined], [null]])('accepts an absent exam of %p', (exam) => {
    expect(renders(withLog(exam))).toBe(true);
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
    expect(renders(withLog(exam))).toBe(false);
  });
});

describe('parseRoom over card fields', () => {
  const withPlayer = (fields: Record<string, unknown>): Record<string, unknown> => {
    const room = playing([0, 'cid-a']);
    return {
      ...room,
      state: room.state && {
        ...room.state,
        players: room.state.players.map((p) => ({ ...p, ...fields })),
      },
    };
  };

  it('accepts absence (legacy) and well-shaped card fields', () => {
    expect(renders(playing([0, 'cid-a']))).toBe(true);
    expect(renders(withPlayer({ cards: ['boots', 'charm'] }))).toBe(true);
    expect(renders(withPlayer({ rollDelta: 3, forcedRoll: 1, shield: true }))).toBe(true);
  });

  it('rejects malformed hands', () => {
    expect(renders(withPlayer({ cards: 'nope' }))).toBe(false);
    expect(renders(withPlayer({ cards: ['ninja'] }))).toBe(false);
    expect(renders(withPlayer({ cards: ['boots', 'boots', 'boots', 'boots'] }))).toBe(false);
  });

  it('rejects malformed modifiers', () => {
    expect(renders(withPlayer({ rollDelta: Number.NaN }))).toBe(false);
    expect(renders(withPlayer({ forcedRoll: 9 }))).toBe(false);
    expect(renders(withPlayer({ shield: 'yes' }))).toBe(false);
  });

  it('rejects a fractional rollDelta, still accepts an integer one', () => {
    expect(renders(withPlayer({ rollDelta: 0.5 }))).toBe(false);
    expect(renders(withPlayer({ rollDelta: -2.5 }))).toBe(false);
    expect(renders(withPlayer({ rollDelta: 3 }))).toBe(true);
    expect(renders(withPlayer({ rollDelta: 0 }))).toBe(true);
  });

  it('rejects a rollDelta at the old stat ceiling, accepts one at the real bound', () => {
    expect(renders(withPlayer({ rollDelta: 1e9 }))).toBe(false);
    expect(renders(withPlayer({ rollDelta: -1e9 }))).toBe(false);
    expect(renders(withPlayer({ rollDelta: MAX_ROLL_DELTA }))).toBe(true);
    expect(renders(withPlayer({ rollDelta: -MAX_ROLL_DELTA }))).toBe(true);
    expect(renders(withPlayer({ rollDelta: MAX_ROLL_DELTA + 1 }))).toBe(false);
  });

  it('bounds the play and buy log keys', () => {
    const room = playing([0, 'cid-a']);
    const withLast = (overrides: Record<string, unknown>): Record<string, unknown> => ({
      ...room,
      state: room.state && { ...room.state, last: lastLike(overrides) },
    });

    expect(renders(withLast({ card: { id: 'boots', left: 1 } }))).toBe(true);
    expect(renders(withLast({ card: { id: 'mischief', target: 0, left: 0 } }))).toBe(true);
    expect(renders(withLast({ bought: 'charm' }))).toBe(true);
    expect(renders(withLast({ shielded: true }))).toBe(true);
    expect(renders(withLast({ handFull: true }))).toBe(true);
    expect(renders(withLast({ paid: 120 }))).toBe(true);
    expect(renders(withLast({ paid: 0 }))).toBe(true);

    expect(renders(withLast({ card: { id: 'ninja', left: 0 } }))).toBe(false);
    expect(renders(withLast({ card: { id: 'boots', left: 99 } }))).toBe(false);
    expect(renders(withLast({ card: { id: 'mischief', target: 5, left: 0 } }))).toBe(false);
    expect(renders(withLast({ bought: 'ninja' }))).toBe(false);
    expect(renders(withLast({ shielded: 'yes' }))).toBe(false);
    expect(renders(withLast({ handFull: 'yes' }))).toBe(false);
    expect(renders(withLast({ paid: -1 }))).toBe(false);
    expect(renders(withLast({ paid: 1.5 }))).toBe(false);
    expect(renders(withLast({ paid: '120' }))).toBe(false);
    expect(renders(withLast({ paid: MAX_STAT_MAGNITUDE + 1 }))).toBe(false);
  });
});

describe('parseRoom and seq', () => {
  it('accepts a state with no seq at all — a document from before this field existed', () => {
    const room = playing([0, 'cid-a']);
    const { seq: _seq, ...rest } = liveState(room);
    const state = rest;

    expect(renders({ ...room, state })).toBe(true);
  });

  it('accepts a well-shaped seq on both state and last', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), seq: 3, last: lastLike({ seq: 3 }) };

    expect(renders({ ...room, state })).toBe(true);
  });

  it('accepts last with no seq while state carries one', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), seq: 3, last: lastLike({}) };

    expect(renders({ ...room, state })).toBe(true);
  });

  it.each([-1, 1.5, '1', {}, Number.NaN])('rejects a state.seq of %p', (seq) => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), seq };

    expect(renders({ ...room, state })).toBe(false);
  });

  it.each([-1, 1.5, '1', {}, Number.NaN])('rejects a last.seq of %p', (seq) => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), last: lastLike({ seq }) };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('rejects a state.seq of MAX_SAFE_INTEGER — its +1 would not be safe', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), seq: Number.MAX_SAFE_INTEGER };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('rejects a last.seq of MAX_SAFE_INTEGER, for the same reason', () => {
    const room = playing([0, 'cid-a']);
    const state = {
      ...liveState(room),
      last: lastLike({ seq: Number.MAX_SAFE_INTEGER }),
    };

    expect(renders({ ...room, state })).toBe(false);
  });

  it('still accepts a large-but-incrementable seq, on both state and last', () => {
    const room = playing([0, 'cid-a']);
    const near = Number.MAX_SAFE_INTEGER - 1;
    const state = { ...liveState(room), seq: near, last: lastLike({ seq: near }) };

    expect(renders({ ...room, state })).toBe(true);
  });

  it('accepts every value in [0, SEQ_CEILING), including the top the reducer can mint', () => {
    const room = playing([0, 'cid-a']);
    const top = SEQ_CEILING - 1;
    const state = { ...liveState(room), seq: top, last: lastLike({ seq: top }) };

    expect(renders({ ...room, state })).toBe(true);
  });

  it('accepts the actual wrapped successor a spin produces at the top of the range', () => {
    const room = playing([0, 'cid-a']);
    const atTop = { ...room, state: { ...liveState(room), seq: SEQ_CEILING - 1 } };

    const wrapped = applySpin(atTop, { type: 'spin', roll: 3, draw: 0.5 });

    expect(wrapped.state?.seq).toBe(0);
    expect(renders(wrapped)).toBe(true);
  });

  it('still rejects a genuinely out-of-range seq at SEQ_CEILING itself', () => {
    const room = playing([0, 'cid-a']);
    const state = { ...liveState(room), seq: SEQ_CEILING };

    expect(renders({ ...room, state })).toBe(false);
  });
});

describe('parseRoom with a rest log', () => {
  const withRest = (rest: unknown): Record<string, unknown> => {
    const room = playing([0, 'cid-a']);
    return {
      ...room,
      state: room.state && { ...room.state, last: lastLike({ roll: 0, rest }) },
    };
  };

  it('accepts the relief a rest actually mints', () => {
    expect(renders(withRest({ stress: restRelief(0) }))).toBe(true);
  });

  it('rejects a malformed relief', () => {
    expect(renders(withRest('nope'))).toBe(false);
    expect(renders(withRest({}))).toBe(false);
    expect(renders(withRest({ stress: -1 }))).toBe(false);
    expect(renders(withRest({ stress: 1.5 }))).toBe(false);
    expect(renders(withRest({ stress: Number.NaN }))).toBe(false);
    expect(renders(withRest({ stress: MAX_STAT_MAGNITUDE + 1 }))).toBe(false);
  });
});

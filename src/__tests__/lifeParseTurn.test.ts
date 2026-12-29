import {
  applyAdvance,
  applySpin,
  createRoom,
  GOAL_INDEX,
  type Room,
  TIERS,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
  atJobStage,
  atUniversity,
  lastLike,
  liveState,
  parsedRoom,
  playing,
  renders,
  spun,
} from './support/roomFixtures';

describe('parseRoom and the last turn log', () => {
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
      nameDraw: 0,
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

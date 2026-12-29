import {
  applySpin,
  MAX_ROLL_DELTA,
  MAX_STAT_MAGNITUDE,
  restRelief,
  SEQ_CEILING,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { lastLike, liveState, playing, renders } from './support/roomFixtures';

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

    const wrapped = applySpin(atTop, { type: 'spin', roll: 3, draw: 0.5, nameDraw: 0 });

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

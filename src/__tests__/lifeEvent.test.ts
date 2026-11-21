import { describe, expect, it } from 'vitest';
import { BABY, TIER_STINGER, WEDDING } from '../audio/lifeSfx';
import type { LifeEvent, Square } from '../core/life/board';
import { createLife, type LifeState, reduce, type TurnLog } from '../core/life/state';
import {
  boardButtons,
  dealtTier,
  eventCue,
  eventPanel,
  luckDowngraded,
  othersLine,
  RETRY_LABEL,
  turnKind,
} from '../ui/lifeEvent';

describe('othersLine', () => {
  it('is null for no event, and for an event that touches nobody else', () => {
    expect(othersLine(null)).toBeNull();
    expect(othersLine({ label: 'x', effects: { money: 10 } })).toBeNull();
  });

  it('names what the crowd gains or loses, signed like the stat cells', () => {
    expect(othersLine({ label: 'x', effects: { money: 60 }, others: { money: -20 } })).toBe(
      'みんな お金 -20',
    );
    expect(othersLine({ label: 'x', effects: { money: -60 }, others: { money: 15 } })).toBe(
      'みんな お金 +15',
    );
  });

  it('lists several stats in STAT_KEYS order', () => {
    const event: LifeEvent = {
      label: 'x',
      effects: { money: -60 },
      others: { stress: -5, money: 15 },
    };

    expect(othersLine(event)).toBe('みんな お金 +15  ストレス -5');
  });

  it('is total: skips junk values and answers null over garbage shapes', () => {
    for (const garbage of [undefined, 'nope', 3, [], { others: 'nope' }, { others: [] }]) {
      expect(othersLine(garbage as unknown as LifeEvent)).toBeNull();
    }
    expect(
      othersLine({ label: 'x', effects: {}, others: { money: 'no' } } as unknown as LifeEvent),
    ).toBeNull();
    expect(
      othersLine({
        label: 'x',
        effects: {},
        others: { money: Number.NaN, stress: 5 },
      } as LifeEvent),
    ).toBe('みんな ストレス +5');
  });
});

describe('eventPanel', () => {
  it('shows the card alone first, offering to go on', () => {
    expect(eventPanel(0, true)).toEqual({
      showStats: false,
      button: { label: 'つぎへ', spinner: false },
    });
  });

  it('adds the stat changes on the second step, offering to close', () => {
    expect(eventPanel(1, true)).toEqual({
      showStats: true,
      button: { label: 'とじる', spinner: false },
    });
  });

  it('gives a player who did not throw no button at all', () => {
    expect(eventPanel(0, false)).toEqual({ showStats: false, button: null });
    expect(eventPanel(1, false)).toEqual({ showStats: true, button: null });
  });

  it('offers nothing once the popup is closed', () => {
    expect(eventPanel(2, true).button).toBeNull();
    expect(eventPanel(2, false).button).toBeNull();
  });

  it('turns the ring in the button while the write is in flight', () => {
    expect(eventPanel(0, true, 'waiting')).toEqual({
      showStats: false,
      button: { label: null, spinner: true },
    });
    expect(eventPanel(1, true, 'waiting')).toEqual({
      showStats: true,
      button: { label: null, spinner: true },
    });
  });

  it('asks for the tap again when the last one never landed', () => {
    expect(eventPanel(0, true, 'retry')).toEqual({
      showStats: false,
      button: { label: RETRY_LABEL, spinner: false },
    });
    expect(eventPanel(1, true, 'retry')).toEqual({
      showStats: true,
      button: { label: RETRY_LABEL, spinner: false },
    });
  });

  it('offers nothing where there was no button', () => {
    expect(eventPanel(0, false, 'retry').button).toBeNull();
    expect(eventPanel(0, false, 'waiting').button).toBeNull();
    expect(eventPanel(2, true, 'retry').button).toBeNull();
    expect(eventPanel(2, true, 'waiting').button).toBeNull();
  });
});

describe('boardButtons', () => {
  it('leaves both live on an open board', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: false,
        job: false,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: true,
      status: true,
    });
  });

  it('keeps リセット live under the event popup', () => {
    expect(
      boardButtons({
        event: true,
        result: false,
        status: false,
        job: false,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });

  it('disables both under the result panel', () => {
    expect(
      boardButtons({
        event: false,
        result: true,
        status: false,
        job: false,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: false,
      status: false,
    });
  });

  it('disables both under the status panel', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: true,
        job: false,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: false,
      status: false,
    });
  });

  it('disables both under the hand panel, like the status panel', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: false,
        job: false,
        exam: false,
        hand: true,
      }),
    ).toEqual({ reset: false, status: false });
  });

  it('keeps リセット live under the job modal', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: false,
        job: true,
        exam: false,
        hand: false,
      }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });

  it('keeps リセット live under the exam modal, and drops ステータス', () => {
    expect(
      boardButtons({
        event: false,
        result: false,
        status: false,
        job: false,
        exam: true,
        hand: false,
      }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });
});

describe('turnKind', () => {
  const base: TurnLog = {
    player: 0,
    roll: 0,
    from: 0,
    to: 0,
    event: null,
    advancedFrom: null,
    step: 2,
  };

  it('separates the exam from the choice it opens', () => {
    const exam: TurnLog = { ...base, exam: { roll: 3, required: 4, passed: false } };
    const choose: TurnLog = { ...base, job: 'freeter' };

    expect(turnKind(exam)).not.toBe(turnKind(choose));
  });

  it('is the same for two snapshots of one turn', () => {
    const log: TurnLog = { ...base, roll: 4, to: 4, step: 0 };

    expect(turnKind(log)).toBe(turnKind({ ...log, step: 1 }));
    expect(turnKind({ ...base, job: 'model' })).toBe(turnKind({ ...base, job: 'model' }));
  });

  it('is the same for two snapshots of one turn even when a seq is present', () => {
    const log: TurnLog = { ...base, roll: 4, to: 4, step: 0, seq: 7 };

    expect(turnKind(log)).toBe(turnKind({ ...log, step: 1 }));
  });

  it('a legacy log with no seq keeps its current identity string', () => {
    const log: TurnLog = { ...base, card: { id: 'boots', left: 1 } };

    expect(turnKind(log)).toBe('play:boots::1');
  });

  it('separates one job from another', () => {
    expect(turnKind({ ...base, job: 'model' })).not.toBe(turnKind({ ...base, job: 'artist' }));
  });

  it('reads an ordinary spin as neither', () => {
    expect(turnKind({ ...base, roll: 4, to: 4 })).toBe(turnKind({ ...base, roll: 2, to: 2 }));
  });

  it('answers for garbage rather than throwing', () => {
    for (const log of [null, undefined, 42, 'exam', {}, { job: 7 }, { exam: 'yes' }]) {
      expect(() => turnKind(log as unknown as TurnLog)).not.toThrow();
    }
    expect(turnKind({} as TurnLog)).toBe(turnKind({ ...base }));
  });

  it('stays total over a garbage seq', () => {
    for (const seq of ['nope', {}, [], Number.NaN, 1.5]) {
      const log = { ...base, seq } as unknown as TurnLog;
      expect(() => turnKind(log)).not.toThrow();
      expect(turnKind(log)).toBe(turnKind(base));
    }
  });

  it('separates a rest from the buy and the spin around it', () => {
    const rest: TurnLog = { ...base, rest: { stress: 60 } };

    expect(turnKind(rest)).not.toBe(turnKind({ ...base, bought: 'boots' }));
    expect(turnKind(rest)).not.toBe(turnKind({ ...base, roll: 4, to: 4 }));
  });

  it('separates plays, buys, and the spins around them', () => {
    const play: TurnLog = { ...base, card: { id: 'boots', left: 1 } };
    const buy: TurnLog = { ...base, bought: 'boots' };

    expect(turnKind(play)).not.toBe(turnKind(buy));
    expect(turnKind(play)).not.toBe('spin');
    expect(turnKind(buy)).not.toBe('spin');
  });

  it('two identical back-to-back plays are distinct via left', () => {
    const first: TurnLog = { ...base, card: { id: 'boots', left: 1 } };
    const second: TurnLog = { ...base, card: { id: 'boots', left: 0 } };

    expect(turnKind(first)).not.toBe(turnKind(second));
  });

  it('same play, two snapshots, same kind', () => {
    const log: TurnLog = { ...base, card: { id: 'bill', target: 1, left: 0 } };

    expect(turnKind(log)).toBe(turnKind({ ...log, card: { id: 'bill', target: 1, left: 0 } }));
  });

  it('a カードマス landing is still a spin, not a buy', () => {
    const landing: TurnLog = { ...base, roll: 3, to: 3, bought: 'boots' };
    expect(turnKind(landing)).toBe('spin');
  });

  it('separates two identical consecutive plays when a buy intervenes between them', () => {
    const base = createLife(['あなた']);
    const armed: LifeState = {
      ...base,
      players: base.players.map((p) => ({
        ...p,
        cards: ['boots', 'boots', 'boots'],
        stats: { ...p.stats, money: 1_000_000 },
      })),
    };

    const afterFirstPlay = reduce(armed, { type: 'play', card: 'boots' });
    const logA = afterFirstPlay.last;
    if (logA === null) throw new Error('a play always writes a log');

    const afterBuy = reduce(afterFirstPlay, { type: 'buy', draw: 0 });
    const afterSecondPlay = reduce(afterBuy, { type: 'play', card: 'boots' });
    const logB = afterSecondPlay.last;
    if (logB === null) throw new Error('a play always writes a log');

    expect(logA.card).toEqual(logB.card);
    expect(logA.player).toBe(logB.player);
    expect(logA.from).toBe(logB.from);
    expect(logA.to).toBe(logB.to);
    expect(logA.roll).toBe(logB.roll);

    expect(turnKind(logA)).not.toBe(turnKind(logB));
  });
});

describe('dealtTier / luckDowngraded', () => {
  const log = (tier?: 'great' | 'good' | 'bad' | 'terrible'): TurnLog => ({
    player: 0,
    roll: 2,
    from: 0,
    to: 2,
    event: { label: 'x', effects: {} },
    ...(tier ? { tier } : {}),
    advancedFrom: null,
    step: 0,
  });
  const square = (tier: Square['tier']): Square => ({ label: '', tier });

  it('colors the popup by the tier that was dealt, not the one promised', () => {
    expect(dealtTier(log('bad'), square('good'))).toBe('bad');
  });

  it('falls back to the square on a legacy log', () => {
    expect(dealtTier(log(), square('good'))).toBe('good');
    expect(dealtTier(log(), square(null))).toBeNull();
  });

  it('plays the stinger of the tier that was dealt', () => {
    expect(eventCue(log('bad'), dealtTier(log('bad'), square('good')))).toBe(TIER_STINGER.bad);
    expect(eventCue(log('great'), 'great')).toBe(TIER_STINGER.great);
  });

  it('gives the wedding and the birth their own fanfare', () => {
    const wedding = { ...log('great'), event: { label: 'プロポーズ成功、結婚！', effects: {} } };
    const birth = { ...log('great'), event: { label: '赤ちゃんが生まれる', effects: {} } };

    expect(eventCue(wedding, 'great')).toBe(WEDDING);
    expect(eventCue(birth, 'great')).toBe(BABY);
  });

  it('answers silence rather than throwing on a log the board never wrote', () => {
    const junk = { ...log(), tier: 'lucky' } as unknown as TurnLog;

    expect(eventCue(log(), null)).toEqual([]);
    expect(eventCue(junk, dealtTier(junk, square(null)))).toEqual([]);
    expect(eventCue({ ...log(), event: null }, null)).toEqual([]);
    expect(eventCue({ ...log(), event: 'nonsense' } as unknown as TurnLog, 'good')).toBe(
      TIER_STINGER.good,
    );
  });

  it('knows when stress took the luck, and when nothing moved', () => {
    expect(luckDowngraded(log('bad'), square('good'))).toBe(true);
    expect(luckDowngraded(log('good'), square('good'))).toBe(false);
    expect(luckDowngraded(log(), square('good'))).toBe(false);
  });

  it('never calls a ハートマス downgraded, whatever tier it dealt', () => {
    const heart: Square = { label: '', tier: null, heart: true };

    expect(luckDowngraded(log('terrible'), heart)).toBe(false);
    expect(luckDowngraded(log('great'), heart)).toBe(false);
  });

  it('still colours a ハートマス by the tier it dealt', () => {
    const heart: Square = { label: '', tier: null, heart: true };

    expect(dealtTier(log('terrible'), heart)).toBe('terrible');
  });
});

import type { Square } from '@aoharu/life-core';
import { createLife, type LifeState, parseTurnLog, reduce, type TurnLog } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { BABY, TIER_STINGER, WEDDING } from '../audio/lifeSfx';
import { dealtTier, eventCue, luckDowngraded, turnKind } from '../ui/lifeEvent';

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

  it('never sees a garbage log: the parser stops it first', () => {
    const junk = [null, undefined, 42, 'exam', {}, { ...base, job: 7 }, { ...base, exam: 'yes' }];
    expect(parseTurnLog(base, 1)).not.toBeNull();

    expect(junk.map((log) => parseTurnLog(log, 1))).toEqual(junk.map(() => null));
  });

  it('never sees a garbage seq: the parser stops it first', () => {
    const junk = ['nope', {}, [], Number.NaN, 1.5].map((seq) => ({ ...base, seq }));

    expect(junk.map((log) => parseTurnLog(log, 1))).toEqual(junk.map(() => null));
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

  it('answers silence for a landing with no tier or no event', () => {
    expect(eventCue(log(), null)).toEqual([]);
    expect(eventCue({ ...log(), event: null }, null)).toEqual([]);
  });

  it('never sees a tier or event the board never wrote: the parser stops them first', () => {
    expect(parseTurnLog(log('good'), 1)).not.toBeNull();
    expect(parseTurnLog({ ...log(), tier: 'lucky' }, 1)).toBeNull();
    expect(parseTurnLog({ ...log(), event: 'nonsense' }, 1)).toBeNull();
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

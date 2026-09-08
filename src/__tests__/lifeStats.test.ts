import { describe, expect, it } from 'vitest';

import {
  applyEffects,
  MAX_STAT_MAGNITUDE,
  START_STATS,
  STAT_KEYS,
  STAT_LABELS,
  type Stats,
  score,
  statLines,
} from '../core/life/stats';

describe('STAT_KEYS', () => {
  it('is the six stats a run is scored on', () => {
    expect(STAT_KEYS).toEqual(['money', 'smart', 'beauty', 'art', 'sport', 'stress']);
  });

  it('labels every one of them, for the HUD and the panels', () => {
    const missing = STAT_KEYS.filter((key) => !STAT_LABELS[key]);

    expect(missing).toEqual([]);
  });

  // The HUD grid, the event popup and the result panel all iterate STAT_KEYS,
  // so a stat added to the interface but not to the list would silently stop
  // being drawn anywhere.
  it('covers every key of the Stats shape', () => {
    expect([...STAT_KEYS].sort()).toEqual(Object.keys(START_STATS).sort());
  });
});

describe('START_STATS', () => {
  it('hands the player money and nothing else', () => {
    expect(START_STATS.money).toBeGreaterThan(0);
    expect(START_STATS.smart).toBe(0);
    expect(START_STATS.beauty).toBe(0);
    expect(START_STATS.art).toBe(0);
    expect(START_STATS.sport).toBe(0);
    expect(START_STATS.stress).toBe(0);
  });
});

describe('applyEffects', () => {
  it('adds each named delta and leaves the rest alone', () => {
    const next = applyEffects(START_STATS, { smart: 25, stress: 10 });

    expect(next.smart).toBe(START_STATS.smart + 25);
    expect(next.stress).toBe(START_STATS.stress + 10);
    expect(next.money).toBe(START_STATS.money);
  });

  it('subtracts as readily as it adds — a stat may go negative', () => {
    const next = applyEffects(START_STATS, { money: -250, art: -55 });

    expect(next.money).toBe(START_STATS.money - 250);
    expect(next.art).toBe(-55);
  });

  it('leaves the stats it was given untouched', () => {
    const before: Stats = { ...START_STATS };

    applyEffects(before, { money: 100 });

    expect(before).toEqual(START_STATS);
  });

  // A forged player already sitting at the bound (unreachable by any real
  // match) must not be pushed past it by an ordinary event's delta — the
  // successor would be a shape isRenderable is bound to reject, wedging
  // every connected client. Clamping here, at applyEffects, is what closes
  // that for the whole system: every stat mutation funnels through this one
  // function, cards included.
  it('clamps a delta that would push a stat over MAX_STAT_MAGNITUDE', () => {
    const stats: Stats = { ...START_STATS, money: MAX_STAT_MAGNITUDE };

    const next = applyEffects(stats, { money: 100 });

    expect(next.money).toBe(MAX_STAT_MAGNITUDE);
  });

  it('clamps a delta that would push a stat under -MAX_STAT_MAGNITUDE', () => {
    const stats: Stats = { ...START_STATS, money: -MAX_STAT_MAGNITUDE };

    const next = applyEffects(stats, { money: -100 });

    expect(next.money).toBe(-MAX_STAT_MAGNITUDE);
  });

  // The clamp must not distort every ordinary value on the way to bounding
  // the extreme ones.
  it('leaves an ordinary value untouched by the clamp', () => {
    const next = applyEffects(START_STATS, { money: 500, stress: -30 });

    expect(next.money).toBe(START_STATS.money + 500);
    expect(next.stress).toBe(START_STATS.stress - 30);
  });
});

describe('score', () => {
  it('sums the five stats worth having', () => {
    const stats: Stats = { money: 240, smart: 85, beauty: 60, art: 30, sport: 45, stress: 0 };

    expect(score(stats)).toBe(460);
  });

  // The one stat you want low. Nothing else in the game says so; this does.
  it('charges for stress rather than crediting it', () => {
    const calm: Stats = { ...START_STATS, stress: 0 };
    const frazzled: Stats = { ...START_STATS, stress: 70 };

    expect(score(frazzled)).toBe(score(calm) - 70);
  });
});

describe('statLines', () => {
  // The popup used to draw only the stats an event touched. It draws all six
  // now, so the shape is fixed and the *deltas* are what varies.
  it('returns every stat, in draw order, whatever the event touched', () => {
    const lines = statLines(START_STATS, { money: 30 });

    expect(lines.map((line) => line.key)).toEqual(STAT_KEYS);
  });

  it('carries the value the stat holds after the event', () => {
    const stats = applyEffects(START_STATS, { money: 300, stress: -10 });

    const lines = statLines(stats, { money: 300, stress: -10 });

    expect(lines.find((line) => line.key === 'money')?.value).toBe(START_STATS.money + 300);
    expect(lines.find((line) => line.key === 'stress')?.value).toBe(START_STATS.stress - 10);
  });

  it('gives a touched stat its delta and an untouched one null', () => {
    const lines = statLines(START_STATS, { smart: 25 });

    expect(lines.find((line) => line.key === 'smart')?.delta).toBe(25);
    expect(lines.find((line) => line.key === 'money')?.delta).toBeNull();
  });

  // null and 0 are different answers: the popup hides the delta text on the
  // first and writes "+0" on the second. An event that names a stat said
  // something about it, even when it said nothing changed.
  it('distinguishes an explicit zero from an absent key', () => {
    const lines = statLines(START_STATS, { art: 0 });

    expect(lines.find((line) => line.key === 'art')?.delta).toBe(0);
  });
});

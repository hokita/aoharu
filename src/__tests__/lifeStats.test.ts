import { describe, expect, it } from 'vitest';

import {
  applyEffects,
  START_STATS,
  STAT_KEYS,
  STAT_LABELS,
  type Stats,
  score,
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

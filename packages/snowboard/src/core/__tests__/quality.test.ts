import { describe, expect, it } from 'vitest';

import { initialTier, lowerTier, TIERS, WARM_UP_SECONDS, watchesFrames } from '../quality.ts';

describe('initialTier', () => {
  it('starts phones on medium', () => {
    expect(initialTier({ coarsePointer: true })).toBe('medium');
  });

  it('starts desktops on high', () => {
    expect(initialTier({ coarsePointer: false })).toBe('high');
  });
});

describe('lowerTier', () => {
  it('steps down one tier and stops at low', () => {
    expect(lowerTier('high')).toBe('medium');
    expect(lowerTier('medium')).toBe('low');
    expect(lowerTier('low')).toBe('low');
  });
});

describe('TIERS', () => {
  it('only ever lowers cost going down', () => {
    const order = [TIERS.high, TIERS.medium, TIERS.low];
    for (const [better, worse] of [
      [order[0], order[1]],
      [order[1], order[2]],
    ]) {
      expect(worse.pixelRatio).toBeLessThan(better.pixelRatio);
      expect(worse.shadowMapSize).toBeLessThanOrEqual(better.shadowMapSize);
    }
    expect(TIERS.low).not.toHaveProperty('outline');
  });
});

describe('watchesFrames', () => {
  it('ignores frame times until physics is ready, so the WASM compile cannot drop a tier', () => {
    expect(watchesFrames({ physicsReadyAt: null, now: 60 })).toBe(false);
  });

  it('waits out a warm-up after physics is ready, then watches', () => {
    expect(watchesFrames({ physicsReadyAt: 10, now: 10 })).toBe(false);
    expect(watchesFrames({ physicsReadyAt: 10, now: 10 + WARM_UP_SECONDS - 0.01 })).toBe(false);
    expect(watchesFrames({ physicsReadyAt: 10, now: 10 + WARM_UP_SECONDS })).toBe(true);
  });
});

describe('lens flare by tier', () => {
  it('shows the flare on high and medium and drops it on low', () => {
    expect([TIERS.high.flare, TIERS.medium.flare, TIERS.low.flare]).toEqual([true, true, false]);
  });
});

describe('sun shadows by tier', () => {
  it('casts real shadows on high and medium and falls back to a blob on low', () => {
    expect([TIERS.high.shadows, TIERS.medium.shadows, TIERS.low.shadows]).toEqual([
      true,
      true,
      false,
    ]);
  });
  it('adds snow glints only on the high tier', () => {
    expect([TIERS.high.glints, TIERS.medium.glints, TIERS.low.glints]).toEqual([
      true,
      false,
      false,
    ]);
  });
});

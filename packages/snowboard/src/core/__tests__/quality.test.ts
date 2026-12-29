import { describe, expect, it } from 'vitest';

import { initialTier, lowerTier, TIERS } from '../quality.ts';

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
    expect(TIERS.low.outline).toBe(false);
  });
});

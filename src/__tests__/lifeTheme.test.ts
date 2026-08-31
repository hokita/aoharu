import { describe, expect, it } from 'vitest';

import { TIERS } from '../core/life/board';
import { STAT_KEYS } from '../core/life/stats';
import { RANK_BADGES, STAT_ICONS, TIER_THEME } from '../ui/lifeTheme';

describe('TIER_THEME', () => {
  it('styles every tier the board can deal', () => {
    for (const tier of TIERS) {
      expect(TIER_THEME[tier].icon).not.toBe('');
    }
  });

  // The icon is the only thing a tile says; colour repeats it. Two tiers
  // sharing a fill would make the repeat a lie.
  it('gives every tier its own fill', () => {
    const fills = new Set(TIERS.map((tier) => TIER_THEME[tier].fill));

    expect(fills.size).toBe(TIERS.length);
  });

  it('gives every tier its own stroke', () => {
    const strokes = new Set(TIERS.map((tier) => TIER_THEME[tier].stroke));

    expect(strokes.size).toBe(TIERS.length);
  });
});

describe('STAT_ICONS', () => {
  it('gives every stat its own icon', () => {
    const icons = new Set(STAT_KEYS.map((key) => STAT_ICONS[key]));

    expect(icons.size).toBe(STAT_KEYS.length);
    for (const icon of icons) expect(icon).not.toBe('');
  });
});

describe('RANK_BADGES', () => {
  it('has one badge per seat, medals first', () => {
    expect(RANK_BADGES).toHaveLength(4);
    expect(RANK_BADGES[0]).toBe('🥇');
    // Fourth place gets no medal, and blank is deliberate: the row number
    // already says 4位.
    expect(RANK_BADGES[3]).toBe('');
  });
});

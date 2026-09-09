import { describe, expect, it } from 'vitest';

import { TIERS } from '../core/life/board';
import { STAT_KEYS } from '../core/life/stats';
import { tileTexture } from '../ui/lifeTextures';
import {
  dieIcon,
  HEART_THEME,
  LIFE_ICON_FILES,
  MEDAL_ICON,
  RANK_MEDAL_TINTS,
  STAT_ICONS,
  TIER_THEME,
} from '../ui/lifeTheme';

describe('TIER_THEME', () => {
  it('gives every tier a loadable icon texture', () => {
    for (const tier of TIERS) {
      expect(LIFE_ICON_FILES[TIER_THEME[tier].icon]).toMatch(/\.svg$/);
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

  // The SVGs are white glyphs; the tint is what makes a skull read red and a
  // star read green, so an untinted (white) icon means a slot was missed.
  it('tints every tier icon', () => {
    for (const tier of TIERS) {
      expect(TIER_THEME[tier].iconTint).not.toBe(0xffffff);
    }
  });
});

describe('STAT_ICONS', () => {
  it('gives every stat its own loadable icon texture', () => {
    const icons = new Set(STAT_KEYS.map((key) => STAT_ICONS[key]));

    expect(icons.size).toBe(STAT_KEYS.length);
    for (const icon of icons) {
      expect(LIFE_ICON_FILES[icon]).toMatch(/\.svg$/);
    }
  });
});

// ハートマス wear an icon like a tier's chip does, but belong to no tier: the
// square promises a gamble, so its dress must not read as any one outcome.
describe('HEART_THEME', () => {
  it('gives the heart square a loadable icon texture', () => {
    expect(LIFE_ICON_FILES[HEART_THEME.icon]).toMatch(/\.svg$/);
  });

  it('shares no fill or stroke with any tier', () => {
    for (const tier of TIERS) {
      expect(HEART_THEME.fill).not.toBe(TIER_THEME[tier].fill);
      expect(HEART_THEME.stroke).not.toBe(TIER_THEME[tier].stroke);
    }
  });
});

describe('RANK_MEDAL_TINTS', () => {
  it('has one tint per seat, medals first', () => {
    expect(RANK_MEDAL_TINTS).toHaveLength(4);
    // Gold, silver, bronze must be told apart by colour alone: the medal
    // texture is one and the same for all three rows.
    const medals = new Set(RANK_MEDAL_TINTS.slice(0, 3));
    expect(medals.size).toBe(3);
    for (const tint of medals) expect(typeof tint).toBe('number');
    // Fourth place gets no medal, and blank is deliberate: the row number
    // already says 4位.
    expect(RANK_MEDAL_TINTS[3]).toBeNull();
  });

  it('backs the medal with a loadable texture', () => {
    expect(LIFE_ICON_FILES[MEDAL_ICON]).toMatch(/\.svg$/);
  });
});

describe('dieIcon', () => {
  // The roulette shows this face before the first spin; an unloadable key
  // would put Phaser's missing-texture marker in the ring.
  it('backs the idle blank face with a loadable texture', () => {
    expect(LIFE_ICON_FILES['life-icon-die-blank']).toMatch(/\.svg$/);
  });

  it('maps every roll to its own loadable face', () => {
    const faces = new Set([1, 2, 3, 4, 5, 6].map((roll) => dieIcon(roll)));

    expect(faces.size).toBe(6);
    for (const face of faces) {
      expect(LIFE_ICON_FILES[face]).toMatch(/\.svg$/);
    }
  });

  // スピードくつ adds 3 to a throw and stacks up to the hand cap, so an
  // effective roll of 15 is reachable — far past the six faces the die
  // has. Phaser answers an unregistered key with its missing-texture
  // checkerboard rather than throwing, so without this the die would
  // silently draw as a broken image on every client, in exactly the
  // situation the card exists to create.
  it('falls back to the blank face for a roll the die has no picture of', () => {
    for (const roll of [0, 7, 9, 15, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(dieIcon(roll)).toBe('life-icon-die-blank');
    }
  });

  // Read off a turn log, which is network data: a garbage roll must still
  // name a texture that exists.
  it('is total: anything unrecognizable draws the blank face', () => {
    for (const garbage of [undefined, null, '3', {}, []]) {
      expect(LIFE_ICON_FILES[dieIcon(garbage as unknown as number)]).toMatch(/\.svg$/);
    }
  });
});

describe('tileTexture', () => {
  // カードマス has tier: null and no endpoint index, so without its own key
  // it falls through to whichever fallback the caller picks — the bug this
  // guards is that fallback landing on the gold ゴール chip.
  it('gives カードマス its own key, distinct from every tier and both endpoints', () => {
    const otherKeys = new Set([
      ...TIERS.map((tier) => tileTexture(tier)),
      tileTexture('start'),
      tileTexture('goal'),
    ]);

    expect(otherKeys.has(tileTexture('card'))).toBe(false);
  });

  it('is stable: the same input always names the same key', () => {
    expect(tileTexture('card')).toBe(tileTexture('card'));
  });
});

describe('LIFE_ICON_FILES', () => {
  it('maps each key to its own file', () => {
    const files = Object.values(LIFE_ICON_FILES);

    expect(new Set(files).size).toBe(files.length);
  });
});

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { TIERS } from '../core/life/board';
import { STAT_KEYS } from '../core/life/stats';
import { tileTexture } from '../ui/lifeTextures';
import {
  CARD_THEME,
  dieIcon,
  HEART_THEME,
  LIFE_ICON_FILES,
  MEDAL_ICON,
  PAYDAY_THEME,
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

  it('gives every tier its own badge', () => {
    const badges = new Set(TIERS.map((tier) => TIER_THEME[tier].badge));

    expect(badges.size).toBe(TIERS.length);
  });

  it('leaves every tier icon untinted, letting the badge carry the colour', () => {
    for (const tier of TIERS) {
      expect(TIER_THEME[tier].iconTint).toBe(0xffffff);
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

describe('HEART_THEME', () => {
  it('gives the heart square a loadable icon texture', () => {
    expect(LIFE_ICON_FILES[HEART_THEME.icon]).toMatch(/\.svg$/);
  });

  it('shares no badge with any tier', () => {
    for (const tier of TIERS) {
      expect(HEART_THEME.badge).not.toBe(TIER_THEME[tier].badge);
    }
  });
});

describe('CARD_THEME', () => {
  it('gives the card square a loadable icon texture', () => {
    expect(LIFE_ICON_FILES[CARD_THEME.icon]).toMatch(/\.svg$/);
  });

  it('shares no badge with any tier', () => {
    for (const tier of TIERS) {
      expect(CARD_THEME.badge).not.toBe(TIER_THEME[tier].badge);
    }
  });
});

describe('PAYDAY_THEME', () => {
  it('gives the payday square a loadable icon texture', () => {
    expect(LIFE_ICON_FILES[PAYDAY_THEME.icon]).toMatch(/\.svg$/);
  });

  it('shares no badge with any tier', () => {
    for (const tier of TIERS) {
      expect(PAYDAY_THEME.badge).not.toBe(TIER_THEME[tier].badge);
    }
  });
});

describe('the non-tier square themes', () => {
  it('give every one of ハートマス, カードマス and 給料マス its own badge', () => {
    const badges = [HEART_THEME.badge, CARD_THEME.badge, PAYDAY_THEME.badge];

    expect(new Set(badges).size).toBe(badges.length);
  });
});

describe('RANK_MEDAL_TINTS', () => {
  it('has one tint per seat, medals first', () => {
    expect(RANK_MEDAL_TINTS).toHaveLength(4);
    const medals = new Set(RANK_MEDAL_TINTS.slice(0, 3));
    expect(medals.size).toBe(3);
    for (const tint of medals) expect(typeof tint).toBe('number');
    expect(RANK_MEDAL_TINTS[3]).toBeNull();
  });

  it('backs the medal with a loadable texture', () => {
    expect(LIFE_ICON_FILES[MEDAL_ICON]).toMatch(/\.svg$/);
  });
});

describe('LIFE_ICON_FILES', () => {
  it('names a file that exists for every texture key', () => {
    for (const [key, file] of Object.entries(LIFE_ICON_FILES)) {
      const path = fileURLToPath(new URL(`../../public/${file}`, import.meta.url));

      expect(existsSync(path), `${key} -> ${file}`).toBe(true);
    }
  });
});

describe('dieIcon', () => {
  it('backs the idle blank face with a loadable texture', () => {
    expect(LIFE_ICON_FILES['life-icon-die-cube-blank']).toMatch(/\.svg$/);
  });

  it('maps every roll to its own loadable face', () => {
    const faces = new Set([1, 2, 3, 4, 5, 6].map((roll) => dieIcon(roll)));

    expect(faces.size).toBe(6);
    for (const face of faces) {
      expect(LIFE_ICON_FILES[face]).toMatch(/\.svg$/);
    }
  });

  it('falls back to the blank face for a roll the die has no picture of', () => {
    for (const roll of [0, 7, 9, 15, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(dieIcon(roll)).toBe('life-icon-die-cube-blank');
    }
  });

  it('is total: anything unrecognizable draws the blank face', () => {
    for (const garbage of [undefined, null, '3', {}, []]) {
      expect(LIFE_ICON_FILES[dieIcon(garbage as unknown as number)]).toMatch(/\.svg$/);
    }
  });
});

describe('tileTexture', () => {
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

import { AWARDS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { AWARD_ICONS, awardBadges, familyBadges, MAX_BADGES } from '../ui/life/badges';
import { HEART_THEME, LIFE_ICON_FILES } from '../ui/lifeTheme';

describe('familyBadges', () => {
  it('is empty for a single player with no children', () => {
    expect(familyBadges('none', 0, null)).toEqual([]);
  });

  it('draws a heart while dating and a ring once married', () => {
    expect(familyBadges('dating', 0, null)).toEqual([{ texture: HEART_THEME.icon, count: 1 }]);
    expect(familyBadges('married', 0, null)).toEqual([{ texture: 'life-icon-ring', count: 1 }]);
  });

  it('names the partner on the heart or the ring, and nowhere else', () => {
    expect(familyBadges('dating', 0, 'みずき')).toEqual([
      { texture: HEART_THEME.icon, count: 1, label: 'みずき' },
    ]);
    expect(familyBadges('married', 2, 'そら')).toStrictEqual([
      { texture: 'life-icon-ring', count: 1, label: 'そら' },
      { texture: 'life-icon-baby', count: 2 },
    ]);
  });

  it('leaves the label off a partner the server has not named yet', () => {
    expect(familyBadges('dating', 0, null)[0]).not.toHaveProperty('label');
  });

  it('draws no name for a single player', () => {
    expect(familyBadges('none', 0, 'みずき')).toEqual([]);
  });

  it('draws one baby counted by the number of children, after the partner', () => {
    expect(familyBadges('married', 3, null)).toEqual([
      { texture: 'life-icon-ring', count: 1 },
      { texture: 'life-icon-baby', count: 3 },
    ]);
  });

  it('ignores a malformed child count', () => {
    expect(familyBadges('none', -2, null)).toEqual([]);
    expect(familyBadges('none', 1.5, null)).toEqual([]);
  });
});

describe('awardBadges', () => {
  it('draws the awards in AWARDS order, one icon each', () => {
    const [first, second] = AWARDS;

    expect(awardBadges([second, first])).toEqual([
      { texture: AWARD_ICONS[first.id], count: 1 },
      { texture: AWARD_ICONS[second.id], count: 1 },
    ]);
  });

  it('draws every award a player took, with no cap', () => {
    expect(awardBadges(AWARDS)).toHaveLength(AWARDS.length);
  });

  it('gives every award its own drawn icon', () => {
    const icons = AWARDS.map((award) => AWARD_ICONS[award.id]);

    expect(new Set(icons).size).toBe(AWARDS.length);
    for (const icon of icons) expect(LIFE_ICON_FILES[icon]).toMatch(/\.svg$/);
  });
});

describe('MAX_BADGES', () => {
  it('fits a married parent who took every award', () => {
    const badges = [...familyBadges('married', 2, 'そら'), ...awardBadges(AWARDS)];

    expect(badges).toHaveLength(MAX_BADGES);
  });
});

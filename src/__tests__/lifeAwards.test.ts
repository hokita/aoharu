import { describe, expect, it } from 'vitest';

import {
  AWARD_BADGE_CAP,
  AWARD_BONUS,
  AWARDS,
  type Award,
  awardBadge,
  awardsOf,
  MORE_AWARDS,
} from '../core/life/awards';
import { START_STATS, type Stats } from '../core/life/stats';

interface Contender {
  stats: Stats;
  children: number;
}

const contender = (stats: Partial<Stats> = {}, children = 0): Contender => ({
  stats: { ...START_STATS, ...stats },
  children,
});

const idsAt = (taken: Award[][], index: number): string[] =>
  (taken[index] ?? []).map((award) => award.id);

describe('AWARDS', () => {
  it('gives every award a distinct id and a distinct icon', () => {
    expect(new Set(AWARDS.map((award) => award.id)).size).toBe(AWARDS.length);
    expect(new Set(AWARDS.map((award) => award.icon)).size).toBe(AWARDS.length);
  });

  it('labels every award', () => {
    for (const award of AWARDS) expect(award.label.length).toBeGreaterThan(0);
  });
});

describe('awardsOf', () => {
  it('returns one list per player, in player order', () => {
    const taken = awardsOf([contender(), contender(), contender()]);

    expect(taken).toHaveLength(3);
  });

  it('hands a category to its leader alone', () => {
    const taken = awardsOf([contender({ smart: 400 }), contender({ smart: 900 })]);

    expect(idsAt(taken, 1)).toContain('smart');
    expect(idsAt(taken, 0)).not.toContain('smart');
  });

  it('breaks a tie by ascending player index', () => {
    const taken = awardsOf([contender({ art: 300 }), contender({ art: 300 })]);

    expect(idsAt(taken, 0)).toContain('art');
    expect(idsAt(taken, 1)).not.toContain('art');
  });

  it('withholds a category nobody scored in', () => {
    const taken = awardsOf([contender(), contender()]);

    expect(idsAt(taken, 0)).not.toContain('art');
    expect(idsAt(taken, 1)).not.toContain('art');
  });

  it('withholds 大家族 from a childless table, and hands it to the largest family', () => {
    expect(awardsOf([contender(), contender()]).flat()).not.toContainEqual(
      expect.objectContaining({ id: 'family' }),
    );

    const taken = awardsOf([contender({}, 1), contender({}, 3)]);
    expect(idsAt(taken, 1)).toContain('family');
    expect(idsAt(taken, 0)).not.toContain('family');
  });

  it('gives のんびり to the least stressed, even at a table of zeroes', () => {
    const stressed = awardsOf([contender({ stress: 300 }), contender({ stress: 80 })]);
    expect(idsAt(stressed, 1)).toContain('calm');
    expect(idsAt(stressed, 0)).not.toContain('calm');

    expect(idsAt(awardsOf([contender(), contender()]), 0)).toContain('calm');
  });

  it('lets one player take every award at once', () => {
    const taken = awardsOf([
      contender({ money: 900, smart: 900, beauty: 900, art: 900, sport: 900, stress: 0 }, 2),
      contender({ money: 100, stress: 500 }),
    ]);

    expect(taken[0]).toHaveLength(AWARDS.length);
    expect(taken[1]).toEqual([]);
  });

  it('reads a player with no children key as childless', () => {
    const legacy = { stats: { ...START_STATS } };

    expect(awardsOf([legacy, contender({}, 1)])[1].map((a) => a.id)).toContain('family');
    expect(awardsOf([legacy]).flat()).not.toContainEqual(expect.objectContaining({ id: 'family' }));
  });

  it('has nothing to hand out at an empty table', () => {
    expect(awardsOf([])).toEqual([]);
  });
});

describe('awardBadge', () => {
  it('strings the icons together in AWARDS order', () => {
    const [first, second] = AWARDS;

    expect(awardBadge([second, first])).toBe(first.icon + second.icon);
  });

  it('is empty for a player who took nothing', () => {
    expect(awardBadge([])).toBe('');
  });

  it('caps the icons drawn, and marks that it dropped some', () => {
    const badge = awardBadge(AWARDS);

    expect([...badge]).toHaveLength(AWARD_BADGE_CAP + 1);
    expect(badge.endsWith(MORE_AWARDS)).toBe(true);
    expect(badge.startsWith(AWARDS[0].icon)).toBe(true);
  });

  it('draws a full cap of icons with no marker', () => {
    const badge = awardBadge(AWARDS.slice(0, AWARD_BADGE_CAP));

    expect([...badge]).toHaveLength(AWARD_BADGE_CAP);
    expect(badge).not.toContain(MORE_AWARDS);
  });

  it('keeps every icon to a single code point', () => {
    for (const award of AWARDS) expect([...award.icon]).toHaveLength(1);
  });
});

describe('AWARD_BONUS', () => {
  it('is worth about a child, so a specialised life is a real strategy', () => {
    expect(AWARD_BONUS).toBeGreaterThan(0);
    expect(Number.isInteger(AWARD_BONUS)).toBe(true);
  });
});

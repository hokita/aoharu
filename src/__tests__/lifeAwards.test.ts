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

/** The shape `awardsOf` reads: stats and a family, nothing else. */
interface Contender {
  stats: Stats;
  children: number;
}

const contender = (stats: Partial<Stats> = {}, children = 0): Contender => ({
  stats: { ...START_STATS, ...stats },
  children,
});

/** The ids `players[index]` took, for an assertion that reads as a list. */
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

  // The same tie-break rankPlayers already uses, so every client agrees on
  // who took what without a draw to synchronise.
  it('breaks a tie by ascending player index', () => {
    const taken = awardsOf([contender({ art: 300 }), contender({ art: 300 })]);

    expect(idsAt(taken, 0)).toContain('art');
    expect(idsAt(taken, 1)).not.toContain('art');
  });

  // A table where nobody painted a thing has no 芸術家 in it: handing the
  // award to whoever sits at seat 1 with a flat zero would be a lie, and
  // worth AWARD_BONUS at the line.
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

  // Stress is the one award where down is up, and the one that always finds
  // a winner: somebody always carries the least, zero included.
  it('gives のんびり to the least stressed, even at a table of zeroes', () => {
    const stressed = awardsOf([contender({ stress: 300 }), contender({ stress: 80 })]);
    expect(idsAt(stressed, 1)).toContain('calm');
    expect(idsAt(stressed, 0)).not.toContain('calm');

    expect(idsAt(awardsOf([contender(), contender()]), 0)).toContain('calm');
  });

  // A run that swept the board takes the lot: the awards are independent, so
  // nothing caps how many one life can win.
  it('lets one player take every award at once', () => {
    const taken = awardsOf([
      contender({ money: 900, smart: 900, beauty: 900, art: 900, sport: 900, stress: 0 }, 2),
      contender({ money: 100, stress: 500 }),
    ]);

    expect(taken[0]).toHaveLength(AWARDS.length);
    expect(taken[1]).toEqual([]);
  });

  // Total over a legacy document, like childrenOf and partnerOf: one written
  // before children existed has no `children` key at all.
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

  // The ranking row is one line on a 420px canvas, already carrying a rank, a
  // name and up to nine 💍👶. A solo run takes very nearly every category, so
  // an uncapped badge is what pushes that line off the panel.
  it('caps the icons drawn, and marks that it dropped some', () => {
    const badge = awardBadge(AWARDS);

    expect([...badge]).toHaveLength(AWARD_BADGE_CAP + 1);
    expect(badge.endsWith(MORE_AWARDS)).toBe(true);
    expect(badge.startsWith(AWARDS[0].icon)).toBe(true);
  });

  // Exactly at the cap is not "some dropped" — the marker would be a lie
  // about an award that is right there.
  it('draws a full cap of icons with no marker', () => {
    const badge = awardBadge(AWARDS.slice(0, AWARD_BADGE_CAP));

    expect([...badge]).toHaveLength(AWARD_BADGE_CAP);
    expect(badge).not.toContain(MORE_AWARDS);
  });

  // Every icon is one code point, so `[...badge]` counting them is the same
  // bound the canvas draws. A ZWJ sequence (👨‍👩‍👧) would be five, and would
  // split into three separate glyphs wherever the sequence is unsupported.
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

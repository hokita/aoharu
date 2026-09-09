import { describe, expect, it } from 'vitest';

import { countUpTotal, MINE_SUFFIX, type ResultRow, resultRowText } from '../ui/lifeResult';

const row = (over: Partial<ResultRow> = {}): ResultRow => ({
  rank: 1,
  name: 'ひろ',
  badges: '',
  total: 1200,
  mine: false,
  ...over,
});

describe('resultRowText', () => {
  it('writes place, name, badges and total', () => {
    expect(resultRowText(row({ rank: 2, badges: '💍👶' }))).toBe('2位  ひろ💍👶  1200');
  });

  it('marks the reader’s own row and nobody else’s', () => {
    expect(resultRowText(row({ mine: true }))).toBe(`1位  ひろ  1200${MINE_SUFFIX}`);
    expect(resultRowText(row({ mine: false }))).not.toContain(MINE_SUFFIX);
  });

  // The whole reason this is a function of `total` and not just of the row:
  // the ceremony draws the same row many times on the way up, and only the
  // number may differ between those draws.
  it('substitutes a count-up total without disturbing the rest of the row', () => {
    const settled = row({ rank: 3, badges: '🏅', mine: true });

    expect(resultRowText(settled, 400)).toBe(`3位  ひろ🏅  400${MINE_SUFFIX}`);
    expect(resultRowText(settled)).toBe(`3位  ひろ🏅  1200${MINE_SUFFIX}`);
  });
});

describe('countUpTotal', () => {
  it('runs from zero to the settled total', () => {
    expect(countUpTotal(1200, 0)).toBe(0);
    expect(countUpTotal(1200, 0.5)).toBe(600);
    expect(countUpTotal(1200, 1)).toBe(1200);
  });

  it('counts in whole numbers', () => {
    expect(Number.isInteger(countUpTotal(999, 1 / 3))).toBe(true);
  });

  // Back and Elastic easings leave [0, 1] on purpose; a row must never print
  // a total above the one it settles on, nor a negative one on the way up.
  it('never prints past the settled total, whichever way the ease overshoots', () => {
    expect(countUpTotal(1200, 1.2)).toBe(1200);
    expect(countUpTotal(1200, -0.2)).toBe(0);
  });

  // A life can end under water — every stat spent and the stress left over.
  it('counts a negative total down to it rather than up past zero', () => {
    expect(countUpTotal(-800, 0)).toBe(0);
    expect(countUpTotal(-800, 0.5)).toBe(-400);
    expect(countUpTotal(-800, 1)).toBe(-800);
    expect(countUpTotal(-800, 1.2)).toBe(-800);
  });

  it('settles rather than propagating a non-finite progress', () => {
    expect(countUpTotal(1200, Number.NaN)).toBe(1200);
  });
});

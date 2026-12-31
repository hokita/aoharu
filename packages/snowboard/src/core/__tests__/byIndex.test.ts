import { describe, expect, it } from 'vitest';

import { byIndex } from '../byIndex.ts';

describe('byIndex', () => {
  it('builds each index once and answers repeats with the same value', () => {
    const built: number[] = [];
    const placement = byIndex(8, (index) => {
      built.push(index);
      return { index };
    });
    const first = placement(3);
    expect(placement(3)).toBe(first);
    expect(placement(-2)).toEqual({ index: -2 });
    expect(built).toEqual([3, -2]);
  });

  it('keeps null answers too, so empty answers are not rebuilt', () => {
    let calls = 0;
    const placement = byIndex(8, () => {
      calls += 1;
      return null;
    });
    placement(1);
    placement(1);
    expect(calls).toBe(1);
  });

  it('forgets the oldest indices past its limit, so a long ride does not keep every segment', () => {
    const built: number[] = [];
    const placement = byIndex(2, (index) => built.push(index));
    for (const index of [1, 2, 3, 1]) placement(index);
    expect(built).toEqual([1, 2, 3, 1]);
  });
});

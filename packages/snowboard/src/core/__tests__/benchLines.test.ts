import { describe, expect, it } from 'vitest';

import { passHeadline, slowFrameLine } from '../benchStats.ts';

const summary = {
  frames: 1700,
  compiles: 0,
  minFps: 41,
  p95: 17.4,
  p99: 21.06,
  over25: [12.3, 40.1],
  over33: [40.1],
};

describe('passHeadline', () => {
  it('leads with the frames over 33 and 25 ms, then the percentiles, the run minimum and the collections', () => {
    expect(passHeadline({ summary, collections: 30, full: 1, airs: 3 })).toBe(
      '>33 1 · >25 2 · p95 17.4 · p99 21.1 ms · min 41 fps · gc 30/1 · airs 3',
    );
  });
});

describe('passHeadline with shader compiles', () => {
  it('adds how many frames compiled a new shader, when any did', () => {
    expect(
      passHeadline({ summary: { ...summary, compiles: 2 }, collections: 0, full: 0, airs: 0 }),
    ).toMatch(/ · new shaders 2$/);
  });
});

describe('slowFrameLine', () => {
  it('lists when the frames over 33 ms came, up to six', () => {
    expect(slowFrameLine([1, 2, 3, 4, 5, 6, 7.5])).toBe('>33 ms at 1.0 2.0 3.0 4.0 5.0 6.0 … s');
    expect(slowFrameLine([40.1])).toBe('>33 ms at 40.1 s');
  });

  it('says nothing when there were none', () => {
    expect(slowFrameLine([])).toBeNull();
  });
});

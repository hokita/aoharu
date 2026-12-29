import { describe, expect, it } from 'vitest';

import {
  chunkAt,
  chunkIndexAt,
  chunkStart,
  type Obstacle,
  visibleChunks,
} from '../core/snow/course';
import { seeded } from '../core/snow/random';
import { HALF_WIDTH, LANE_WIDTH, RIDER_R } from '../core/snow/tuning';

type Interval = [number, number];

function freeIntervals(obstacles: readonly Obstacle[]): Interval[] {
  const blocked = obstacles
    .map((o): Interval => [o.x - o.r, o.x + o.r])
    .sort((a, b) => a[0] - b[0]);
  const free: Interval[] = [];
  let cursor = -HALF_WIDTH;
  for (const [from, to] of blocked) {
    if (from > cursor) free.push([cursor, Math.min(from, HALF_WIDTH)]);
    cursor = Math.max(cursor, to);
  }
  if (cursor < HALF_WIDTH) free.push([cursor, HALF_WIDTH]);
  return free.filter(([a, b]) => b > a);
}

function widest(intervals: Interval[]): number {
  return Math.max(0, ...intervals.map(([a, b]) => b - a));
}

function sharedWidth(a: Interval[], b: Interval[]): number {
  let best = 0;
  for (const [a0, a1] of a) {
    for (const [b0, b1] of b) best = Math.max(best, Math.min(a1, b1) - Math.max(a0, b0));
  }
  return best;
}

describe('seeded', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = seeded(42);
    const b = seeded(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('returns values in [0, 1)', () => {
    const next = seeded(9);
    for (let i = 0; i < 1000; i++) {
      const v = next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('chunkAt', () => {
  it('hands back the same chunk when asked again, without rebuilding it', () => {
    expect(chunkAt(7, 30)).toBe(chunkAt(7, 30));
  });

  it('cannot be changed by a caller, down to each obstacle', () => {
    const chunk = chunkAt(7, 30);
    expect(Object.isFrozen(chunk)).toBe(true);
    expect(chunk.length).toBeGreaterThan(0);
    for (const obstacle of chunk) expect(Object.isFrozen(obstacle)).toBe(true);
  });

  it('is deterministic for a seed and index', () => {
    expect(chunkAt(7, 30)).toEqual(chunkAt(7, 30));
  });

  it('differs between seeds', () => {
    expect(chunkAt(7, 30)).not.toEqual(chunkAt(8, 30));
  });

  it('keeps 80 m clear after the runway, holds 1 obstacle per chunk to 770 m, then ramps to 10 by 1,110 m', () => {
    expect(chunkAt(1, 3)).toHaveLength(0);
    expect(chunkAt(1, 4)).toHaveLength(1);
    expect(chunkAt(1, 36)).toHaveLength(1);
    expect(chunkAt(1, 37)).toHaveLength(2);
    expect(chunkAt(1, 53)).toHaveLength(9);
    expect(chunkAt(1, 54)).toHaveLength(10);
    expect(chunkAt(1, 200)).toHaveLength(10);
  });

  it('keeps every obstacle on the course and wholly inside its chunk', () => {
    for (let index = 0; index <= 80; index++) {
      for (const o of chunkAt(5, index)) {
        expect(Math.abs(o.x)).toBeLessThanOrEqual(HALF_WIDTH);
        expect(o.z - o.r).toBeGreaterThanOrEqual(chunkStart(index));
        expect(o.z + o.r).toBeLessThanOrEqual(chunkStart(index + 1));
      }
    }
  });

  it('starts the first chunk after a 30 m runway', () => {
    expect(chunkStart(0)).toBe(30);
    expect(chunkStart(1)).toBe(50);
  });

  it('uses tree and rock radii', () => {
    const radii = new Set(chunkAt(3, 60).map((o) => `${o.kind}:${o.r}`));
    for (const r of radii) expect(['tree:0.6', 'rock:0.8']).toContain(r);
  });

  it('leaves a free lane of at least 2.4 m in every chunk', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (let index = 0; index <= 80; index++) {
        expect(widest(freeIntervals(chunkAt(seed, index)))).toBeGreaterThanOrEqual(LANE_WIDTH);
      }
    }
  });

  it('joins the lanes of neighbouring chunks wide enough for the rider', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (let index = 0; index < 80; index++) {
        const here = freeIntervals(chunkAt(seed, index));
        const next = freeIntervals(chunkAt(seed, index + 1));
        expect(sharedWidth(here, next)).toBeGreaterThanOrEqual(RIDER_R * 2);
      }
    }
  });
});

describe('visibleChunks', () => {
  it('returns the chunks from just behind the rider to past the fog line', () => {
    const chunks = visibleChunks(4, 500);
    const index = chunkIndexAt(500);
    expect(chunks[0]).toEqual(chunkAt(4, index - 1));
    const lastStart = chunkStart(index - 1 + chunks.length - 1);
    expect(lastStart).toBeGreaterThanOrEqual(500 + 110);
  });

  it('returns no obstacles behind the start', () => {
    expect(visibleChunks(4, 0)[0]).toEqual([]);
  });
});

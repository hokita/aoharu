import { describe, expect, it } from 'vitest';

import { seeded } from '../core/snow/random';
import { settledTrail, stepTrail, TRAIL_CAP, TRAIL_START, trailAngles } from '../core/snow/trail';

const chainSum = (angles: readonly [number, number][], axis: 0 | 1) =>
  angles.reduce((sum, angle) => sum + Math.abs(angle[axis]), 0);

describe('stepTrail', () => {
  it('keeps the ponytail and scarf below horizontal for 10 s of random input', () => {
    const rand = seeded(5);
    let state = TRAIL_START;
    for (let t = 0; t < 10_000; ) {
      const dt = rand() * 50;
      t += dt;
      state = stepTrail(state, rand() * 2, Math.round(rand() * 2 - 1), rand() * 2 - 1, dt);
      const { pony, scarf } = trailAngles(state);
      expect(chainSum(pony, 0)).toBeLessThanOrEqual(TRAIL_CAP);
      expect(chainSum(scarf, 0)).toBeLessThanOrEqual(TRAIL_CAP);
      expect(chainSum(pony, 1)).toBeLessThanOrEqual(TRAIL_CAP);
      expect(chainSum(scarf, 1)).toBeLessThanOrEqual(TRAIL_CAP);
    }
  });

  it('stays below horizontal with the strongest wind, steering and tilt held', () => {
    for (const steer of [-1, 1]) {
      for (const tilt of [-1, 1]) {
        let state = TRAIL_START;
        for (let t = 0; t < 3000; t += 16) {
          state = stepTrail(state, 5, steer, tilt, 16);
          const { pony, scarf } = trailAngles(state);
          for (const chain of [pony, scarf]) {
            expect(chainSum(chain, 0)).toBeLessThanOrEqual(TRAIL_CAP);
            expect(chainSum(chain, 1)).toBeLessThanOrEqual(TRAIL_CAP);
          }
        }
      }
    }
  });

  it('settles at rest when the wind, steering and tilt drop to 0', () => {
    let state = stepTrail(TRAIL_START, 0.8, 1, 0.3, 500);
    for (let t = 0; t < 5000; t += 16) state = stepTrail(state, 0, 0, 0, 16);
    const rest = trailAngles(settledTrail(0, 0, 0));
    const now = trailAngles(state);
    for (const [i, angle] of now.pony.entries()) {
      expect(angle[0]).toBeCloseTo(rest.pony[i][0], 3);
      expect(angle[1]).toBeCloseTo(rest.pony[i][1], 3);
    }
  });

  it('swings the ponytail out to the side on a turn', () => {
    let left = TRAIL_START;
    let right = TRAIL_START;
    for (let t = 0; t < 1000; t += 16) {
      left = stepTrail(left, 0.6, -1, 0, 16);
      right = stepTrail(right, 0.6, 1, 0, 16);
    }
    expect(trailAngles(left).pony[0][1]).not.toBeCloseTo(trailAngles(right).pony[0][1], 2);
  });
});

describe('settledTrail', () => {
  it('holds a fixed angle per wind with no sway, for reduced motion', () => {
    const a = trailAngles(settledTrail(0.6, 1, 0));
    const b = trailAngles(settledTrail(0.6, 1, 0));
    expect(a).toEqual(b);
    expect(trailAngles(settledTrail(0.9, 0, 0)).pony[0][0]).toBeLessThan(a.pony[0][0]);
  });
});

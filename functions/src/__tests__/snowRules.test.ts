import { describe, expect, it } from 'vitest';

import { speedAt } from '../../../src/core/snow/motion';
import { rampAt } from '../../../src/core/snow/ramps';
import { trickBonus } from '../../../src/core/snow/tricks';
import {
  CHUNK_LENGTH,
  MAX_SPEED,
  RAMP_FIRST_CHUNK,
  RAMP_PERIOD,
  SPEED_GAIN,
  START_SPEED,
  STEP_MS,
  TRICK_BONUS,
} from '../../../src/core/snow/tuning';
import { BONUS_PER_KICKER, GRACE_MS, maxSnowScore, SNOW_COURSE } from '../snowRules';

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);
const SWEEP_STEPS = (600 * 1000) / STEP_MS;

function lipsOf(seed: number, upTo: number): number[] {
  const lips: number[] = [];
  for (let index = 0; index * CHUNK_LENGTH < upTo; index++) {
    const ramp = rampAt(seed, index);
    if (ramp !== null) lips.push(ramp.z);
  }
  return lips;
}

interface Shortfall {
  seed: number;
  seconds: number;
  honest: number;
  limit: number;
}

function firstShortfall(): Shortfall | null {
  const dt = STEP_MS / 1000;
  const lips = SEEDS.map((seed) => lipsOf(seed, MAX_SPEED * 600));
  const passed = SEEDS.map(() => 0);
  let t = 0;
  let z = 0;
  for (let step = 1; step <= SWEEP_STEPS; step++) {
    t += dt;
    z += speedAt(t) * dt;
    const limit = maxSnowScore(step * STEP_MS - GRACE_MS);
    for (const [i, seed] of SEEDS.entries()) {
      while (passed[i] < lips[i].length && lips[i][passed[i]] < z) passed[i] += 1;
      const honest = Math.floor(z) + BONUS_PER_KICKER * passed[i];
      if (honest > limit) return { seed, seconds: t, honest, limit };
    }
  }
  return null;
}

describe('maxSnowScore', () => {
  it('allows 736 m at 30 s, 5,904 m at 180 s and 10,384 m at 300 s', () => {
    expect([30, 180, 300].map((s) => maxSnowScore(s * 1000))).toEqual([736, 5904, 10384]);
  });

  it('uses the speed curve and kicker spacing the client ships', () => {
    expect(SNOW_COURSE).toEqual({
      startSpeed: START_SPEED,
      speedGain: SPEED_GAIN,
      maxSpeed: MAX_SPEED,
      chunkLength: CHUNK_LENGTH,
      rampFirstChunk: RAMP_FIRST_CHUNK,
      rampPeriod: RAMP_PERIOD,
    });
  });

  it('gives 10 s of grace and the largest trick bonus for every kicker', () => {
    expect(GRACE_MS).toBe(10_000);
    expect(BONUS_PER_KICKER).toBe(Math.max(...TRICK_BONUS));
  });

  it('never refuses the stepped client ride with 80 m on every kicker passed, token 10 s late, seeds 1-50, to 600 s', () => {
    expect(firstShortfall()).toBeNull();
  });

  it('never pays more for one landing than the limit allows per kicker, whatever the spin', () => {
    const paid = Array.from({ length: 64 }, (_, halfTurns) => trickBonus(halfTurns));
    expect(Math.max(...paid)).toBe(BONUS_PER_KICKER);
  });

  it('allows nothing before the run could have started', () => {
    expect(maxSnowScore(-GRACE_MS - 1)).toBe(0);
  });
});

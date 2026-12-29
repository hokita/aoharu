import { describe, expect, it } from 'vitest';

import { rampAt } from '../../../src/core/snow/ramps';
import {
  CHUNK_LENGTH,
  MAX_SPEED,
  RAMP_FIRST_CHUNK,
  RAMP_PERIOD,
  SPEED_GAIN,
  START_SPEED,
  TRICK_BONUS,
} from '../../../src/core/snow/tuning';
import { BONUS_PER_KICKER, GRACE_MS, maxSnowScore, SNOW_COURSE } from '../snowRules';

const rideDistance = (seconds: number) => {
  const toTop = (MAX_SPEED - START_SPEED) / SPEED_GAIN;
  const accelerating = Math.min(seconds, toTop);
  const cruising = Math.max(seconds - toTop, 0);
  return START_SPEED * accelerating + (SPEED_GAIN * accelerating ** 2) / 2 + MAX_SPEED * cruising;
};

function kickersBefore(seed: number, distance: number): number {
  let count = 0;
  for (let index = 0; index * CHUNK_LENGTH < distance; index++) {
    const ramp = rampAt(seed, index);
    if (ramp !== null && ramp.z < distance) count += 1;
  }
  return count;
}

describe('maxSnowScore', () => {
  it('allows 736 m at 30 s, 5,903 m at 180 s and 10,383 m at 300 s', () => {
    expect([30, 180, 300].map((s) => maxSnowScore(s * 1000))).toEqual([736, 5903, 10383]);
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

  it('never allows less than the distance plus 80 m per kicker passed, seeds 1-50, to 600 s', () => {
    for (let seconds = 0; seconds <= 600; seconds += 10) {
      const distance = rideDistance(seconds);
      for (let seed = 1; seed <= 50; seed++) {
        const honest = Math.floor(distance) + BONUS_PER_KICKER * kickersBefore(seed, distance);
        expect(
          maxSnowScore(seconds * 1000 - GRACE_MS),
          `${seed} at ${seconds} s`,
        ).toBeGreaterThanOrEqual(honest);
      }
    }
  });

  it('allows nothing before the run could have started', () => {
    expect(maxSnowScore(-GRACE_MS - 1)).toBe(0);
  });
});

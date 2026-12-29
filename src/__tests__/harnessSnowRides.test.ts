import { describe, expect, it } from 'vitest';
import { AIR_SHOT_MS, kickerRide, RAMP_SHOT_MS } from '../../tools/harness/snowRides';
import { SNOW_SEEDS } from '../../tools/harness/snowSeeds';
import { chunkIndexAt } from '../core/snow/course';
import { rampAt } from '../core/snow/ramps';

describe('harness kicker rides', () => {
  it('shows the rider in the air for the air shot', () => {
    const ride = kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS);
    expect(ride.air).not.toBeNull();
    expect(ride.y).toBeGreaterThan(1);
    expect(ride.crashed).toBe(false);
  });

  it('shows a kicker 10 to 20 m ahead for the ramp shot', () => {
    const ride = kickerRide(SNOW_SEEDS.jumps, RAMP_SHOT_MS);
    const index = chunkIndexAt(ride.z);
    const ahead = [0, 1]
      .map((offset) => rampAt(SNOW_SEEDS.jumps, index + offset))
      .find((ramp) => ramp !== null && ramp.z > ride.z);
    expect(ride.air).toBeNull();
    expect(ride.crashed).toBe(false);
    expect((ahead?.z ?? 0) - ride.z).toBeGreaterThan(10);
    expect((ahead?.z ?? 0) - ride.z).toBeLessThan(20);
  });

  it('is the same ride every time', () => {
    expect(kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS)).toEqual(
      kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS),
    );
  });
});

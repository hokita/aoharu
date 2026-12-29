import { describe, expect, it } from 'vitest';

import { SNOW_SEEDS, straightCrashMs } from '../../tools/harness/snowSeeds';

const RUN_SHOT_BY_MS = 6000;

describe('harness snow seeds', () => {
  it('crashes the result seed riding straight, so the result screen shows', () => {
    expect(straightCrashMs(SNOW_SEEDS.crashesEarly)).toBeLessThan(15_000);
  });

  it('keeps the run seed riding straight well past the run shot', () => {
    expect(straightCrashMs(SNOW_SEEDS.survivesStraight)).toBeGreaterThan(RUN_SHOT_BY_MS * 2);
  });
});

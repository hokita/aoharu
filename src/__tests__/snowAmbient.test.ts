import { describe, expect, it } from 'vitest';

import { BREATH_EVERY_MS, breathPuffs, CRASH_SHAKE_MS, crashShake } from '../core/snow/ambient';

describe('breathPuffs', () => {
  it('puffs three times near the start of each 2.5 s cycle', () => {
    expect(breathPuffs(600, true)).toHaveLength(3);
    expect(breathPuffs(600 + BREATH_EVERY_MS, true)).toEqual(breathPuffs(600, true));
  });

  it('stays clear between puffs', () => {
    expect(breathPuffs(2000, true)).toEqual([]);
  });

  it('drifts each puff away from her face as it grows', () => {
    const [early] = breathPuffs(300, true);
    const [later] = breathPuffs(700, true);
    expect(later.offset[0]).toBeGreaterThan(early.offset[0]);
    expect(later.scale).toBeGreaterThan(early.scale);
  });

  it('shows nothing when asked not to, as while riding or with reduced motion', () => {
    expect(breathPuffs(600, false)).toEqual([]);
  });
});

describe('crashShake', () => {
  it('shakes the camera just after the crash', () => {
    const offset = crashShake(40, false);
    expect(Math.hypot(...offset)).toBeGreaterThan(0.02);
  });

  it('stops after 200 ms', () => {
    expect(crashShake(CRASH_SHAKE_MS, false)).toEqual([0, 0, 0]);
    expect(crashShake(1000, false)).toEqual([0, 0, 0]);
  });

  it('dies down over its 200 ms', () => {
    const peak = (from: number, to: number) => {
      let most = 0;
      for (let t = from; t < to; t += 2) most = Math.max(most, Math.hypot(...crashShake(t, false)));
      return most;
    };
    expect(peak(150, 200)).toBeLessThan(peak(0, 50));
  });

  it('does not shake without a crash or with reduced motion', () => {
    expect(crashShake(null, false)).toEqual([0, 0, 0]);
    expect(crashShake(40, true)).toEqual([0, 0, 0]);
  });
});

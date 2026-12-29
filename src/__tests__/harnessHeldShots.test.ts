import { describe, expect, it } from 'vitest';
import { SLOPE_SHOTS } from '../../tools/harness/snowScenarios';

describe('held slope shots for comparing looks frame by frame', () => {
  it('holds the rider on the snow at 860 m', () => {
    const shot = SLOPE_SHOTS['snow-held-run'];
    expect([shot?.ride.z, shot?.ride.y, shot?.ride.air, shot?.pixelRatio]).toEqual([
      860,
      0,
      null,
      undefined,
    ]);
  });

  it('holds the same spot 2 m in the air', () => {
    const shot = SLOPE_SHOTS['snow-held-air'];
    expect([shot?.ride.z, shot?.ride.y, shot?.ride.air === null]).toEqual([860, 2, false]);
  });

  it('holds the same spot at pixel ratio 1', () => {
    const shot = SLOPE_SHOTS['snow-held-ratio1'];
    expect([shot?.ride.z, shot?.pixelRatio]).toEqual([860, 1]);
  });

  it('holds the title screen', () => {
    expect(SLOPE_SHOTS['snow-held-title']?.sheet?.phase).toBe('title');
  });
});

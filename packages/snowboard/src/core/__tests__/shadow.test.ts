import { describe, expect, it } from 'vitest';

import { KICKER } from '../course.ts';
import { directLight, SHADOW_HALF_SIZE, shadowFrame } from '../shadow.ts';
import { SUN_DIRECTION } from '../sky.ts';

describe('shadowFrame', () => {
  it('puts the light up the sun direction from the focus and aims it at the focus', () => {
    const frame = shadowFrame({ x: 0, y: 0, z: 0 }, 1024);
    const offset = {
      x: frame.light.x - frame.target.x,
      y: frame.light.y - frame.target.y,
      z: frame.light.z - frame.target.z,
    };
    const length = Math.hypot(offset.x, offset.y, offset.z);
    expect(offset.x / length).toBeCloseTo(SUN_DIRECTION.x);
    expect(offset.y / length).toBeCloseTo(SUN_DIRECTION.y);
    expect(offset.z / length).toBeCloseTo(SUN_DIRECTION.z);
  });

  it('moves the box in whole shadow texels so the edges do not shimmer', () => {
    const texel = (SHADOW_HALF_SIZE * 2) / 512;
    const frame = shadowFrame({ x: 1.2345, y: -0.4, z: 77.777 }, 512);
    expect(frame.target.x / texel).toBeCloseTo(Math.round(frame.target.x / texel), 6);
    expect(frame.target.z / texel).toBeCloseTo(Math.round(frame.target.z / texel), 6);
    expect(Math.abs(frame.target.z - 77.777)).toBeLessThanOrEqual(texel / 2);
  });
});

describe('directLight', () => {
  it('lights flat snow from the low sun ahead', () => {
    expect(directLight({ x: 0, y: 1, z: 0 })).toBeGreaterThan(0.3);
  });

  it('leaves a kicker ramp, which faces back up the hill, at most 85% as lit as the snow', () => {
    const steepest = Math.atan((2 * KICKER.height) / KICKER.length);
    const ramp = { x: 0, y: Math.cos(steepest), z: -Math.sin(steepest) };
    expect(directLight(ramp)).toBeLessThanOrEqual(0.85 * directLight({ x: 0, y: 1, z: 0 }));
  });
});

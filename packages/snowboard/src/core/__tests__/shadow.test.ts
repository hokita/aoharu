import { describe, expect, it } from 'vitest';

import { KICKER } from '../course.ts';
import { directLight, SHADOW_HALF_SIZE, shadowAxes, shadowFrame } from '../shadow.ts';
import { SUN_DIRECTION, SUN_INTENSITY } from '../sky.ts';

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

  it('moves the box in whole texels of the light camera so still shadow edges do not shimmer', () => {
    const texel = (SHADOW_HALF_SIZE * 2) / 512;
    const focus = { x: 1.2345, y: -0.4, z: 77.777 };
    const frame = shadowFrame(focus, 512);
    const { right, up } = shadowAxes();
    const along = (v: { x: number; y: number; z: number }, axis: typeof right) =>
      v.x * axis.x + v.y * axis.y + v.z * axis.z;
    for (const axis of [right, up]) {
      const steps = along(frame.target, axis) / texel;
      expect(steps).toBeCloseTo(Math.round(steps), 6);
      expect(Math.abs(along(frame.target, axis) - along(focus, axis))).toBeLessThanOrEqual(
        texel / 2,
      );
    }
    expect(along(frame.target, SUN_DIRECTION)).toBeCloseTo(along(focus, SUN_DIRECTION));
  });
});

describe('shadowAxes', () => {
  it('matches the light camera: unit axes square to each other and to the sun, right one level', () => {
    const { right, up } = shadowAxes();
    const dot = (a: typeof right, b: typeof right) => a.x * b.x + a.y * b.y + a.z * b.z;
    expect(dot(right, right)).toBeCloseTo(1);
    expect(dot(up, up)).toBeCloseTo(1);
    expect(dot(right, up)).toBeCloseTo(0);
    expect(dot(right, SUN_DIRECTION)).toBeCloseTo(0);
    expect(dot(up, SUN_DIRECTION)).toBeCloseTo(0);
    expect(right.y).toBeCloseTo(0);
    expect(up.y).toBeGreaterThan(0);
  });
});

describe('directLight', () => {
  it('lights flat snow from the low sun ahead at full strength', () => {
    expect(SUN_INTENSITY * directLight({ x: 0, y: 1, z: 0 })).toBeGreaterThanOrEqual(1);
  });

  it('leaves a kicker ramp, which faces back up the hill, at most 85% as lit as the snow', () => {
    const steepest = Math.atan((2 * KICKER.height) / KICKER.length);
    const ramp = { x: 0, y: Math.cos(steepest), z: -Math.sin(steepest) };
    expect(directLight(ramp)).toBeLessThanOrEqual(0.85 * directLight({ x: 0, y: 1, z: 0 }));
  });
});

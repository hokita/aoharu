import type { Vec3 } from './ride.ts';
import { SUN_DIRECTION } from './sky.ts';
import { toWorld } from './slope.ts';

export const SHADOW_HALF_SIZE = 15;
const LIGHT_DISTANCE = 40;

export type ShadowFrame = { light: Vec3; target: Vec3 };

export function shadowFrame(focus: Vec3, mapSize: number): ShadowFrame {
  const texel = (SHADOW_HALF_SIZE * 2) / mapSize;
  const snap = (value: number) => Math.round(value / texel) * texel;
  const target = { x: snap(focus.x), y: snap(focus.y), z: snap(focus.z) };
  return {
    target,
    light: {
      x: target.x + SUN_DIRECTION.x * LIGHT_DISTANCE,
      y: target.y + SUN_DIRECTION.y * LIGHT_DISTANCE,
      z: target.z + SUN_DIRECTION.z * LIGHT_DISTANCE,
    },
  };
}

export function directLight(slopeNormal: Vec3): number {
  const normal = toWorld(slopeNormal);
  return Math.max(
    0,
    normal.x * SUN_DIRECTION.x + normal.y * SUN_DIRECTION.y + normal.z * SUN_DIRECTION.z,
  );
}

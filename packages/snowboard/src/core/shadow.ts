import type { Vec3 } from './ride.ts';
import { SUN_DIRECTION } from './sky.ts';
import { toWorld } from './slope.ts';

export const SHADOW_HALF_SIZE = 15;
export const SHADOW_ONLY_LAYER = 1;
const LIGHT_DISTANCE = 40;

export type ShadowFrame = { light: Vec3; target: Vec3 };

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

function unit(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

const WORLD_UP: Vec3 = { x: 0, y: 1, z: 0 };
const RIGHT = unit(cross(WORLD_UP, SUN_DIRECTION));
const UP = cross(SUN_DIRECTION, RIGHT);

export function shadowAxes(): { right: Vec3; up: Vec3 } {
  return { right: RIGHT, up: UP };
}

export function shadowFrame(focus: Vec3, mapSize: number): ShadowFrame {
  const texel = (SHADOW_HALF_SIZE * 2) / mapSize;
  const snap = (value: number) => Math.round(value / texel) * texel;
  const across = snap(dot(focus, RIGHT));
  const upward = snap(dot(focus, UP));
  const depth = dot(focus, SUN_DIRECTION);
  const target = {
    x: RIGHT.x * across + UP.x * upward + SUN_DIRECTION.x * depth,
    y: RIGHT.y * across + UP.y * upward + SUN_DIRECTION.y * depth,
    z: RIGHT.z * across + UP.z * upward + SUN_DIRECTION.z * depth,
  };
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
  return Math.max(0, dot(toWorld(slopeNormal), SUN_DIRECTION));
}

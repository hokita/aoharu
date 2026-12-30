import type { Vec3 } from './ride.ts';

export const SLOPE_RADIANS = (12 * Math.PI) / 180;

const COS = Math.cos(SLOPE_RADIANS);
const SIN = Math.sin(SLOPE_RADIANS);

export function toWorld(point: Vec3): Vec3 {
  return { x: point.x, y: point.y * COS - point.z * SIN, z: point.y * SIN + point.z * COS };
}

export function toSlope(point: Vec3): Vec3 {
  return { x: point.x, y: point.y * COS + point.z * SIN, z: point.z * COS - point.y * SIN };
}

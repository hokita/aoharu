import type { Point } from './boardPose.ts';

export const MAX_LEAN = (35 * Math.PI) / 180;
const GRAVITY = 9.81;
const LEAN_EASE_SECONDS = 0.15;

export type Level = { yaw: number; pitch: number; mid: Point };

export function turnLean(speed: number, headingRate: number, grounded: boolean): number {
  if (!grounded) return 0;
  const lean = Math.atan((-speed * headingRate) / GRAVITY);
  return Math.min(MAX_LEAN, Math.max(-MAX_LEAN, lean));
}

export function easeLean(current: number, target: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-dt / LEAN_EASE_SECONDS));
}

export function levelFeet(back: Point, front: Point): Level {
  const dx = front.x - back.x;
  const dy = front.y - back.y;
  const dz = front.z - back.z;
  return {
    yaw: Math.atan2(-dz, dx),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    mid: { x: (back.x + front.x) / 2, y: (back.y + front.y) / 2, z: (back.z + front.z) / 2 },
  };
}

export function placeLevelled({ yaw, pitch, mid }: Level, point: Point): Point {
  const x = point.x - mid.x;
  const y = point.y - mid.y;
  const z = point.z - mid.z;
  const turnedX = x * Math.cos(-yaw) + z * Math.sin(-yaw);
  const turnedZ = -x * Math.sin(-yaw) + z * Math.cos(-yaw);
  return {
    x: turnedX * Math.cos(-pitch) - y * Math.sin(-pitch),
    y: turnedX * Math.sin(-pitch) + y * Math.cos(-pitch) + mid.y,
    z: turnedZ,
  };
}

export function clipRoll(level: Level, head: Point): number {
  const placed = placeLevelled(level, head);
  return Math.atan2(placed.z, placed.y - level.mid.y);
}

export function extraLean(target: number, roll: number): number {
  const remaining = target - roll;
  return Math.sign(remaining) === Math.sign(target) ? remaining : 0;
}

export const MAX_HEAD_TURN = (40 * Math.PI) / 180;

export const SWITCH_HEAD_TURN = (-150 * Math.PI) / 180;

export type Riding = 'regular' | 'switch';

export function headTurn(edge: number, riding: Riding): number {
  const carve = Math.max(-1, Math.min(1, -edge)) * MAX_HEAD_TURN;
  return riding === 'switch' ? SWITCH_HEAD_TURN + carve : carve;
}

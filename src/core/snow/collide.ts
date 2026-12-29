import type { Obstacle } from './course';
import { HALF_WIDTH, RIDER_R } from './tuning';

export function offCourse(x: number): boolean {
  return Math.abs(x) > HALF_WIDTH;
}

export function hitsObstacle(x: number, z: number, obstacles: readonly Obstacle[]): boolean {
  return obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < RIDER_R + o.r);
}

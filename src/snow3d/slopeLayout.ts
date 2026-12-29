import type { Obstacle } from '../core/snow/course';
import type { Ride } from '../core/snow/ride';
import { HALF_WIDTH, TREE_R } from '../core/snow/tuning';

export type Vec3 = [number, number, number];

export const VIEW_AHEAD = 110;
export const VIEW_BEHIND = 10;
const CAMERA_HEIGHT = 5.6;
const CAMERA_BACK = 8.2;
const LOOK_AHEAD = 11;
const WALL_SPACING = 2.5;
const WALL_ROWS: readonly number[] = [HALF_WIDTH + 0.9, HALF_WIDTH + 2.4];

export function chaseCamera(ride: Ride): { position: Vec3; target: Vec3 } {
  return {
    position: [0, CAMERA_HEIGHT, -ride.z + CAMERA_BACK],
    target: [0, 0, -ride.z - LOOK_AHEAD],
  };
}

export function wallTrees(z: number): Obstacle[] {
  const first = Math.floor((z - VIEW_BEHIND) / WALL_SPACING);
  const last = Math.ceil((z + VIEW_AHEAD) / WALL_SPACING);
  const trees: Obstacle[] = [];
  for (let row = first; row <= last; row++) {
    const x = WALL_ROWS[Math.abs(row) % WALL_ROWS.length];
    for (const side of [-1, 1]) {
      trees.push({ x: side * x, z: row * WALL_SPACING, r: TREE_R, kind: 'tree' });
    }
  }
  return trees;
}

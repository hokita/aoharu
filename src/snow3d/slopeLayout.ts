import type { Obstacle } from '../core/snow/course';
import type { SnowPhase } from '../core/snow/flow';
import type { Ride } from '../core/snow/ride';
import { RESULT_AFTER_CRASH_MS } from '../core/snow/riderPose';
import { HALF_WIDTH, TREE_R, VIEW_AHEAD } from '../core/snow/tuning';
import { add, lerp, type Vec3 } from '../core/snow/vec';

export interface CameraView {
  position: Vec3;
  target: Vec3;
  fov: number;
}

export const VIEW_BEHIND = 10;
export const RIDER_SCALE = 1.3;
const CHASE_FOV = 55;
const CAMERA_HEIGHT = 5.6;
const CAMERA_BACK = 8.2;
const LOOK_AHEAD = 11;
const PORTRAIT_FOV = 40;
const PORTRAIT_EYE: Vec3 = [4.6, 1.7, 5.0];
const PORTRAIT_AIM: Vec3 = [-0.3, 0.35, -0.3];
const VIEW_EASE_MS = 400;
const SIGHTLINE_MARGIN = 1;
const WALL_SPACING = 2.5;
const WALL_ROWS: readonly number[] = [HALF_WIDTH + 0.9, HALF_WIDTH + 2.4];

export function chaseCamera(ride: Ride): CameraView {
  return {
    position: [0, CAMERA_HEIGHT, -ride.z + CAMERA_BACK],
    target: [0, 0, -ride.z - LOOK_AHEAD],
    fov: CHASE_FOV,
  };
}

export function portraitCamera(ride: Ride): CameraView {
  const rider: Vec3 = [ride.x, 0, -ride.z];
  return {
    position: add(rider, PORTRAIT_EYE),
    target: add(rider, PORTRAIT_AIM),
    fov: PORTRAIT_FOV,
  };
}

export interface ViewInput {
  phase: SnowPhase;
  ride: Ride;
  crashMs: number | null;
}

function chasing({ phase, ride, crashMs }: ViewInput): boolean {
  if (phase === 'riding' || phase === 'paused') return true;
  return ride.crashed && (crashMs ?? 0) < RESULT_AFTER_CRASH_MS;
}

export function viewFor(input: ViewInput): CameraView {
  return chasing(input) ? chaseCamera(input.ride) : portraitCamera(input.ride);
}

function distanceToSegment(x: number, z: number, from: Vec3, to: Vec3): number {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const along = ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz);
  const k = Math.max(0, Math.min(1, along));
  return Math.hypot(x - (from[0] + dx * k), z - (from[2] + dz * k));
}

export function shownObstacles(
  obstacles: readonly Obstacle[],
  input: ViewInput,
): readonly Obstacle[] {
  if (chasing(input)) return obstacles;
  const { position, target } = portraitCamera(input.ride);
  return obstacles.filter(
    (o) => distanceToSegment(o.x, -o.z, position, target) > o.r + SIGHTLINE_MARGIN,
  );
}

export function approachView(current: CameraView, target: CameraView, dtMs: number): CameraView {
  const k = Math.min(1, Math.max(dtMs, 0) / VIEW_EASE_MS);
  if (k === 1) return target;
  return {
    position: lerp(current.position, target.position, k),
    target: lerp(current.target, target.target, k),
    fov: current.fov + (target.fov - current.fov) * k,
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

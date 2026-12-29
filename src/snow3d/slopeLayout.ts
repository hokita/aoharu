import { crashShake } from '../core/snow/ambient';
import type { Obstacle } from '../core/snow/course';
import type { SnowPhase } from '../core/snow/flow';
import type { Ride } from '../core/snow/ride';
import { RESULT_AFTER_CRASH_MS } from '../core/snow/riderPose';
import { HALF_WIDTH, RAMP_HEIGHT, RAMP_LENGTH, TREE_R, VIEW_AHEAD } from '../core/snow/tuning';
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
const CAMERA_RISE = 0.5;
const AIM_RISE = 0.75;
const SHADOW_SHRINK_PER_METRE = 0.25;
const LIP_PITCH = Math.atan((2 * RAMP_HEIGHT) / RAMP_LENGTH);
const PORTRAIT_FOV = 40;
const PORTRAIT_EYE: Vec3 = [4.6, 1.7, 5.0];
const PORTRAIT_AIM: Vec3 = [-0.3, 0.35, -0.3];
const VIEW_TURN_MS = 400;
const SIGHTLINE_MARGIN = 1;
const WALL_SPACING = 2.5;
const WALL_ROWS: readonly number[] = [HALF_WIDTH + 0.9, HALF_WIDTH + 2.4];

export function chaseCamera(ride: Ride): CameraView {
  return {
    position: [ride.x, CAMERA_HEIGHT + ride.y * CAMERA_RISE, -ride.z + CAMERA_BACK],
    target: [ride.x, ride.y * AIM_RISE, -ride.z - LOOK_AHEAD],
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

function blendViews(from: CameraView, to: CameraView, k: number): CameraView {
  return {
    position: lerp(from.position, to.position, k),
    target: lerp(from.target, to.target, k),
    fov: from.fov + (to.fov - from.fov) * k,
  };
}

const smoothstep = (k: number) => k * k * (3 - 2 * k);

export function stepCamera(
  chase: number | null,
  input: ViewInput,
  dtMs: number,
  still = false,
): { chase: number; view: CameraView } {
  const goal = chasing(input) ? 1 : 0;
  const step = Math.max(dtMs, 0) / VIEW_TURN_MS;
  const next =
    chase === null || still ? goal : chase + Math.max(-step, Math.min(step, goal - chase));
  if (next === 1) return { chase: next, view: chaseCamera(input.ride) };
  if (next === 0) return { chase: next, view: portraitCamera(input.ride) };
  return {
    chase: next,
    view: blendViews(portraitCamera(input.ride), chaseCamera(input.ride), smoothstep(next)),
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

export function shakeView(view: CameraView, crashMs: number | null, still: boolean): CameraView {
  const offset = crashShake(crashMs, still);
  if (offset.every((v) => v === 0)) return view;
  return { ...view, position: add(view.position, offset), target: add(view.target, offset) };
}

export function shadowUnder(ride: Ride): { drop: number; scale: number } {
  if (ride.air === null) return { drop: 0, scale: 1 };
  const drop = ride.y / RIDER_SCALE;
  return { drop, scale: 1 / (1 + drop * SHADOW_SHRINK_PER_METRE) };
}

export function riderYaw(input: ViewInput): number {
  const { ride } = input;
  if (ride.air !== null) return ride.air.spin;
  return ride.missed !== null && chasing(input) ? ride.missed : 0;
}

export function riderPitch(ride: Ride): number {
  if (ride.air === null) return Math.atan((2 * Math.sqrt(ride.y * RAMP_HEIGHT)) / RAMP_LENGTH);
  return Math.max(-LIP_PITCH, Math.min(LIP_PITCH, Math.atan2(ride.air.vy, ride.v)));
}

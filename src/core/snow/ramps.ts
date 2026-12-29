import { laneCentre } from './lane';
import { mixSeed, seeded } from './random';
import {
  CHUNK_LENGTH,
  CORRIDOR_HALF,
  GRAVITY,
  LAUNCH_BASE,
  LAUNCH_PER_SPEED,
  MAX_SPEED,
  PAD_SECONDS,
  RAMP_FIRST_CHUNK,
  RAMP_HEIGHT,
  RAMP_LENGTH,
  RAMP_MAX_X,
  RAMP_PERIOD,
  RAMP_SLOTS,
  RAMP_WIDTH,
  RIDER_R,
  RUNWAY,
  SPEED_GAIN,
  START_SPEED,
  STEP_MS,
  VIEW_AHEAD,
} from './tuning';

export interface Ramp {
  readonly x: number;
  readonly z: number;
}

interface Placed {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly kind: 'tree' | 'rock';
}

const RAMP_SALT = 0x5bd1e995;
const APPROACH_CLEAR = RAMP_LENGTH + 6;
const ROCK_FREE_PAST_LIP = 1.5;
const ROCK_FREE_BEFORE_LANDING = 4;

function slotOf(seed: number, block: number): number {
  return Math.floor(seeded(mixSeed(seed ^ RAMP_SALT, block))() * RAMP_SLOTS);
}

export function rampAt(seed: number, index: number): Ramp | null {
  const fromFirst = index - RAMP_FIRST_CHUNK;
  if (fromFirst < 0) return null;
  if (fromFirst % RAMP_PERIOD !== slotOf(seed, Math.floor(fromFirst / RAMP_PERIOD))) return null;
  const x = Math.max(-RAMP_MAX_X, Math.min(RAMP_MAX_X, laneCentre(seed, index)));
  return { x, z: RUNWAY + index * CHUNK_LENGTH + CHUNK_LENGTH / 2 };
}

export function visibleRamps(seed: number, z: number): Ramp[] {
  const first = Math.floor((z - RUNWAY) / CHUNK_LENGTH) - 1;
  const last = Math.floor((z + VIEW_AHEAD - RUNWAY) / CHUNK_LENGTH) + 1;
  const ramps: Ramp[] = [];
  for (let index = first; index <= last; index++) {
    const ramp = rampAt(seed, index);
    if (ramp !== null) ramps.push(ramp);
  }
  return ramps;
}

export function speedAtZ(z: number): number {
  return Math.min(Math.sqrt(START_SPEED ** 2 + 2 * SPEED_GAIN * Math.max(z, 0)), MAX_SPEED);
}

export function launchSpeed(v: number): number {
  return LAUNCH_BASE + LAUNCH_PER_SPEED * v;
}

export function airSeconds(v: number): number {
  const vy = launchSpeed(v);
  return (vy + Math.sqrt(vy ** 2 + 2 * GRAVITY * RAMP_HEIGHT)) / GRAVITY;
}

export function landingZ(ramp: Ramp): number {
  const v = speedAtZ(ramp.z);
  return ramp.z + v * airSeconds(v);
}

function padEndZ(ramp: Ramp): number {
  const v = speedAtZ(ramp.z);
  const seconds = airSeconds(v) + STEP_MS / 1000 + PAD_SECONDS;
  return ramp.z + Math.min(v + SPEED_GAIN * seconds, MAX_SPEED) * seconds;
}

export function clearsObstacle(ramp: Ramp, obstacle: Placed): boolean {
  if (Math.abs(obstacle.x - ramp.x) > CORRIDOR_HALF + obstacle.r) return false;
  const landing = landingZ(ramp);
  const padEnd = padEndZ(ramp);
  const nearEdge = obstacle.z - obstacle.r - RIDER_R;
  if (obstacle.z < ramp.z - APPROACH_CLEAR || nearEdge > padEnd) return false;
  if (obstacle.kind === 'tree') return true;
  return (
    obstacle.z <= ramp.z + ROCK_FREE_PAST_LIP || obstacle.z >= landing - ROCK_FREE_BEFORE_LANDING
  );
}

export function rampHeightAt(ramp: Ramp, x: number, z: number): number {
  if (Math.abs(x - ramp.x) > RAMP_WIDTH / 2) return 0;
  const along = (z - (ramp.z - RAMP_LENGTH)) / RAMP_LENGTH;
  if (along <= 0 || along > 1) return 0;
  return RAMP_HEIGHT * along ** 2;
}

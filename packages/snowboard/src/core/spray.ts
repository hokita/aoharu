import { SLOPE_GRAVITY, type Vec3 } from './ride.ts';

export type Spray = {
  position: Float32Array;
  velocity: Float32Array;
  age: Float32Array;
  life: Float32Array;
  next: number;
  carry: number;
};

export type CarveInput = {
  position: Vec3;
  heading: number;
  speed: number;
  edge: number;
  grounded: boolean;
};

export const SPRAY_POOL = 400;
export const LANDING_PUFFS = { min: 12, max: 60, perImpact: 8, reduced: 6 };

const PUFFS_PER_EDGE_SPEED = 14;
const MIN_SPRAY_SPEED = 3;
const DRAG = 2.2;
const LIFE = { min: 0.5, spread: 0.5 };
const MAX_PUFF = 0.45;
const EDGE_OFFSET = 0.2;

export function createSpray(size: number): Spray {
  return {
    position: new Float32Array(size * 3),
    velocity: new Float32Array(size * 3),
    age: new Float32Array(size).fill(1),
    life: new Float32Array(size),
    next: 0,
    carry: 0,
  };
}

export function sprayRate({
  speed,
  edge,
  grounded,
}: Omit<CarveInput, 'position' | 'heading'>): number {
  if (!grounded) return 0;
  return PUFFS_PER_EDGE_SPEED * Math.min(Math.abs(edge), 1) * Math.max(speed - MIN_SPRAY_SPEED, 0);
}

function spawn(spray: Spray, at: Vec3, velocity: Vec3, random: () => number): void {
  const i = spray.next;
  spray.next = (i + 1) % spray.life.length;
  spray.position.set([at.x, at.y, at.z], i * 3);
  spray.velocity.set([velocity.x, velocity.y, velocity.z], i * 3);
  spray.age[i] = 0;
  spray.life[i] = LIFE.min + LIFE.spread * random();
}

export function emitCarve(spray: Spray, input: CarveInput, dt: number, random: () => number): void {
  const due = spray.carry + sprayRate(input) * dt;
  const count = Math.min(Math.floor(due), spray.life.length);
  spray.carry = due - Math.floor(due);
  const travel = { x: Math.sin(input.heading), z: Math.cos(input.heading) };
  const outward = -Math.sign(input.edge);
  const side = { x: -travel.z * outward, z: travel.x * outward };
  const { x, y, z } = input.position;
  for (let n = 0; n < count; n++) {
    const throwSpeed = 1.5 + input.speed * 0.12 * (0.6 + random());
    const along = input.speed * 0.3 * random();
    spawn(
      spray,
      { x: x + side.x * EDGE_OFFSET, y, z: z + side.z * EDGE_OFFSET },
      {
        x: side.x * throwSpeed + travel.x * along,
        y: 1.2 + random(),
        z: side.z * throwSpeed + travel.z * along,
      },
      random,
    );
  }
}

export function emitLanding(
  spray: Spray,
  at: Vec3,
  impact: number,
  reducedMotion: boolean,
  random: () => number,
): void {
  const { min, max, perImpact, reduced } = LANDING_PUFFS;
  const count = reducedMotion
    ? reduced
    : Math.min(Math.max(Math.round(impact * perImpact), min), max);
  for (let n = 0; n < count; n++) {
    const angle = ((n + random()) / count) * Math.PI * 2;
    const speed = 1 + impact * 0.25 * random();
    spawn(
      spray,
      at,
      { x: Math.cos(angle) * speed, y: 0.8 + random(), z: Math.sin(angle) * speed },
      random,
    );
  }
}

export function stepSpray(spray: Spray, dt: number): void {
  const slow = Math.exp(-DRAG * dt);
  for (let i = 0; i < spray.life.length; i++) {
    const age = (spray.age[i] ?? 0) + dt;
    spray.age[i] = age;
    if (age >= (spray.life[i] ?? 0)) continue;
    const v = spray.velocity;
    const p = spray.position;
    const k = i * 3;
    v[k] = (v[k] ?? 0) * slow + SLOPE_GRAVITY.x * dt;
    v[k + 1] = (v[k + 1] ?? 0) * slow + SLOPE_GRAVITY.y * dt;
    v[k + 2] = (v[k + 2] ?? 0) * slow + SLOPE_GRAVITY.z * dt;
    p[k] = (p[k] ?? 0) + (v[k] ?? 0) * dt;
    p[k + 1] = (p[k + 1] ?? 0) + (v[k + 1] ?? 0) * dt;
    p[k + 2] = (p[k + 2] ?? 0) + (v[k + 2] ?? 0) * dt;
  }
}

export function puffSize(age: number, life: number): number {
  if (age >= life) return 0;
  const t = age / life;
  return MAX_PUFF * Math.sin(Math.PI * t) * (0.5 + t);
}

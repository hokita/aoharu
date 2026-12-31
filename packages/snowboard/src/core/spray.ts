import { SLOPE_GRAVITY, type Vec3 } from './ride.ts';

export type Spray = {
  position: Float32Array;
  velocity: Float32Array;
  age: Float32Array;
  life: Float32Array;
  scale: Float32Array;
  spin: Float32Array;
  frame: Uint8Array;
  weight: Float32Array;
  shade: Float32Array;
  next: number;
  owed: { carve: number; brake: number; grind: number };
  carved: number;
};

export type RideInput = {
  position: Vec3;
  heading: number;
  speed: number;
  edge: number;
  grounded: boolean;
  skid: boolean;
  grinding: boolean;
};

export type SprayStyle = { share: number; plume: boolean };

export const LANDING_PUFFS = { min: 12, max: 60, perImpact: 8, reduced: 6, dust: 3 };
export const CHUNK_FRAMES = 4;
export const PLUME_SPEED = 40 / 3.6;
export const GRIND_TRAIL = {
  perSpeed: 2.5,
  maxAlive: 14,
  edge: 0.2,
  tail: 0.6,
  scale: { min: 0.55, spread: 0.25 },
  life: { min: 0.35, spread: 0.2 },
  shade: 0.72,
};

const PUFFS_PER_EDGE_SPEED = 14;
const MIN_SPRAY_SPEED = 3;
const BRAKE_PUFFS_PER_SPEED = 28;
const MIN_BRAKE_SPEED = 3 / 3.6;
const BRAKE_FAN = (70 * Math.PI) / 180;
const DRAG = 2.2;
const LIFE = { min: 0.5, spread: 0.5 };
const DUST_LIFE = { min: 1, spread: 0.4 };
const MAX_PUFF = 0.45;
const EDGE_OFFSET = 0.2;
const NOSE_OFFSET = 0.3;
const CHUNK_SCALE = { min: 0.6, spread: 0.7 };
const DUST_SCALE = { min: 2.2, spread: 0.4 };
const PLUME_SCALE = { min: 0.6, spread: 0.2 };
const MAX_SPIN = 4;
const MAX_CARVE_LIFT = 3;
const PLUME_EVERY = 4;
const SPAWN_LIFT = 0.12;
const DUST_WEIGHT = 0.05;

type Puff = {
  at: Vec3;
  velocity: Vec3;
  scale: number;
  life: number;
  weight?: number;
  shade?: number;
};

export function createSpray(size: number): Spray {
  return {
    position: new Float32Array(size * 3),
    velocity: new Float32Array(size * 3),
    age: new Float32Array(size).fill(1),
    life: new Float32Array(size),
    scale: new Float32Array(size),
    spin: new Float32Array(size),
    frame: new Uint8Array(size),
    weight: new Float32Array(size).fill(1),
    shade: new Float32Array(size).fill(1),
    next: 0,
    owed: { carve: 0, brake: 0, grind: 0 },
    carved: 0,
  };
}

export function sprayRate({
  speed,
  edge,
  grounded,
}: Pick<RideInput, 'speed' | 'edge' | 'grounded'>): number {
  if (!grounded) return 0;
  return PUFFS_PER_EDGE_SPEED * Math.min(Math.abs(edge), 1) * Math.max(speed - MIN_SPRAY_SPEED, 0);
}

export function brakeRate({
  speed,
  skid,
  grounded,
}: Pick<RideInput, 'speed' | 'skid' | 'grounded'>): number {
  if (!grounded || !skid || speed < MIN_BRAKE_SPEED) return 0;
  return BRAKE_PUFFS_PER_SPEED * (speed - MIN_BRAKE_SPEED);
}

export function grindRate({ speed, grinding }: Pick<RideInput, 'speed' | 'grinding'>): number {
  if (!grinding) return 0;
  const { perSpeed, maxAlive, life } = GRIND_TRAIL;
  return Math.min(
    perSpeed * Math.max(speed - MIN_SPRAY_SPEED, 0),
    maxAlive / (life.min + life.spread),
  );
}

const between = (range: { min: number; spread: number }, random: () => number) =>
  range.min + range.spread * random();

function spawn(spray: Spray, puff: Puff, random: () => number): void {
  const i = spray.next;
  spray.next = (i + 1) % spray.life.length;
  spray.position.set([puff.at.x, puff.at.y + SPAWN_LIFT, puff.at.z], i * 3);
  spray.velocity.set([puff.velocity.x, puff.velocity.y, puff.velocity.z], i * 3);
  spray.age[i] = 0;
  spray.life[i] = puff.life;
  spray.scale[i] = puff.scale;
  spray.weight[i] = puff.weight ?? 1;
  spray.shade[i] = puff.shade ?? 1;
  spray.spin[i] = (random() * 2 - 1) * MAX_SPIN;
  spray.frame[i] = Math.min(Math.floor(random() * CHUNK_FRAMES), CHUNK_FRAMES - 1);
}

function due(spray: Spray, kind: keyof Spray['owed'], rate: number, dt: number): number {
  const owed = spray.owed[kind] + rate * dt;
  spray.owed[kind] = owed - Math.floor(owed);
  return Math.min(Math.floor(owed), spray.life.length);
}

function carvePuff(input: RideInput, plume: boolean, random: () => number): Puff {
  const travel = { x: Math.sin(input.heading), z: Math.cos(input.heading) };
  const outward = -Math.sign(input.edge);
  const side = { x: -travel.z * outward, z: travel.x * outward };
  const { x, y, z } = input.position;
  const at = { x: x + side.x * EDGE_OFFSET, y, z: z + side.z * EDGE_OFFSET };
  const bite = input.speed * Math.min(Math.abs(input.edge), 1);
  const throwSpeed = 1.5 + input.speed * 0.12 * (0.6 + random());
  const along = input.speed * 0.3 * random();
  if (plume) {
    return {
      at,
      velocity: {
        x: side.x * throwSpeed * 0.6 + travel.x * along,
        y: 3.5 + 1.5 * random(),
        z: side.z * throwSpeed * 0.6 + travel.z * along,
      },
      scale: between(PLUME_SCALE, random),
      life: between(LIFE, random),
    };
  }
  return {
    at,
    velocity: {
      x: side.x * throwSpeed + travel.x * along,
      y: Math.min(0.8 + 0.09 * bite + 0.6 * random(), MAX_CARVE_LIFT),
      z: side.z * throwSpeed + travel.z * along,
    },
    scale: between(CHUNK_SCALE, random),
    life: between(LIFE, random),
  };
}

function grindPuff(input: RideInput, side: number, random: () => number): Puff {
  const travel = { x: Math.sin(input.heading), z: Math.cos(input.heading) };
  const across = { x: travel.z * side, z: -travel.x * side };
  const { x, y, z } = input.position;
  const reach = GRIND_TRAIL.edge * random();
  const shed = 0.3 + 0.4 * random();
  return {
    at: {
      x: x - travel.x * GRIND_TRAIL.tail + across.x * reach,
      y,
      z: z - travel.z * GRIND_TRAIL.tail + across.z * reach,
    },
    velocity: {
      x: travel.x * input.speed + across.x * shed,
      y: 0.3 * random(),
      z: travel.z * input.speed + across.z * shed,
    },
    scale: between(GRIND_TRAIL.scale, random),
    life: between(GRIND_TRAIL.life, random),
    shade: GRIND_TRAIL.shade,
  };
}

function brakePuff(input: RideInput, random: () => number): Puff {
  const angle = input.heading + (random() * 2 - 1) * BRAKE_FAN;
  const fan = { x: Math.sin(angle), z: Math.cos(angle) };
  const { x, y, z } = input.position;
  const reach = 1 + input.speed * 0.25 * (0.5 + random());
  return {
    at: {
      x: x + Math.sin(input.heading) * NOSE_OFFSET,
      y,
      z: z + Math.cos(input.heading) * NOSE_OFFSET,
    },
    velocity: { x: fan.x * reach, y: 0.6 + 0.9 * random(), z: fan.z * reach },
    scale: between(CHUNK_SCALE, random),
    life: between(LIFE, random),
  };
}

export function emitRide(
  spray: Spray,
  input: RideInput,
  dt: number,
  random: () => number,
  style: SprayStyle,
): void {
  const carves = due(spray, 'carve', sprayRate(input) * style.share, dt);
  const brakes = due(spray, 'brake', brakeRate(input) * style.share, dt);
  const plumes = style.plume && input.speed > PLUME_SPEED;
  for (let n = 0; n < carves; n++) {
    const plume = plumes && spray.carved % PLUME_EVERY === 0;
    spray.carved += 1;
    spawn(spray, carvePuff(input, plume, random), random);
  }
  for (let n = 0; n < brakes; n++) spawn(spray, brakePuff(input, random), random);
  const flakes = due(spray, 'grind', grindRate(input) * style.share, dt);
  for (let n = 0; n < flakes; n++) {
    spawn(spray, grindPuff(input, spray.next % 2 === 0 ? 1 : -1, random), random);
  }
}

export function emitLanding(
  spray: Spray,
  at: Vec3,
  impact: number,
  reducedMotion: boolean,
  random: () => number,
): void {
  const { min, max, perImpact, reduced, dust } = LANDING_PUFFS;
  const count = reducedMotion
    ? reduced
    : Math.min(Math.max(Math.round(impact * perImpact), min), max);
  for (let n = 0; n < count; n++) {
    const angle = ((n + random()) / count) * Math.PI * 2;
    const speed = 1.2 + impact * 0.25 * random();
    const velocity = {
      x: Math.cos(angle) * speed,
      y: 0.8 + 0.6 * random(),
      z: Math.sin(angle) * speed,
    };
    spawn(
      spray,
      { at, velocity, scale: between(CHUNK_SCALE, random), life: between(LIFE, random) },
      random,
    );
  }
  if (reducedMotion) return;
  for (let n = 0; n < dust; n++) {
    const angle = random() * Math.PI * 2;
    const drift = 0.2 + 0.5 * random();
    const velocity = {
      x: Math.cos(angle) * drift,
      y: 0.5 + 0.4 * random(),
      z: Math.sin(angle) * drift,
    };
    spawn(
      spray,
      {
        at,
        velocity,
        scale: between(DUST_SCALE, random),
        life: between(DUST_LIFE, random),
        weight: DUST_WEIGHT,
      },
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
    const pull = (spray.weight[i] ?? 1) * dt;
    v[k] = (v[k] ?? 0) * slow + SLOPE_GRAVITY.x * pull;
    v[k + 1] = (v[k + 1] ?? 0) * slow + SLOPE_GRAVITY.y * pull;
    v[k + 2] = (v[k + 2] ?? 0) * slow + SLOPE_GRAVITY.z * pull;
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

export function puffOpacity(age: number, life: number): number {
  if (age >= life) return 0;
  return 1 - (age / life) ** 2;
}

import type { SnowPhase } from './flow';
import type { Ride } from './ride';
import { CARVE_SPEED } from './tuning';

export interface Chip {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  lifeMs: number;
  size: number;
}

export interface SprayState {
  chips: readonly Chip[];
  owed: number;
  burst: boolean;
}

export interface SprayInput {
  phase: SnowPhase;
  ride: Ride;
  still: boolean;
}

export const SPRAY_CAPACITY = 40;
export const SPRAY_START: SprayState = { chips: [], owed: 0, burst: false };
const GRAVITY = 9.8;
const BASE_RATE = 6;
const CARVE_RATE = 70;
const CRASH_CHIPS = 30;
const LIFE_MS = 650;
const EDGE_OFFSET = 0.3;

type Random = () => number;

function carveChip(ride: Ride, rand: Random): Chip {
  const side = Math.sign(ride.vx) || (rand() < 0.5 ? -1 : 1);
  const carve = Math.min(1, Math.abs(ride.vx) / CARVE_SPEED);
  return {
    x: ride.x + side * EDGE_OFFSET,
    y: 0.05,
    z: -ride.z + 0.2 + rand() * 0.4,
    vx: side * (0.6 + rand() * 2.4 * carve),
    vy: 1 + rand() * 2 * (0.4 + carve),
    vz: 0.5 + rand() * 1.5,
    lifeMs: LIFE_MS * (0.7 + rand() * 0.5),
    size: 0.025 + rand() * 0.03,
  };
}

function crashChip(ride: Ride, rand: Random): Chip {
  const angle = rand() * Math.PI * 2;
  const speed = 1 + rand() * 3;
  return {
    x: ride.x,
    y: 0.3,
    z: -ride.z,
    vx: Math.cos(angle) * speed,
    vy: 2 + rand() * 3,
    vz: Math.sin(angle) * speed,
    lifeMs: LIFE_MS * (0.8 + rand() * 0.6),
    size: 0.04 + rand() * 0.04,
  };
}

function age(chip: Chip, dt: number): Chip {
  return {
    ...chip,
    x: chip.x + chip.vx * dt,
    y: Math.max(0, chip.y + chip.vy * dt),
    z: chip.z + chip.vz * dt,
    vy: chip.vy - GRAVITY * dt,
    lifeMs: chip.lifeMs - dt * 1000,
  };
}

export function stepSpray(
  state: SprayState,
  input: SprayInput,
  dtMs: number,
  rand: Random,
): SprayState {
  if (input.still) return SPRAY_START;
  const { ride, phase } = input;
  const dt = Math.max(dtMs, 0) / 1000;
  const chips = state.chips.map((chip) => age(chip, dt)).filter((chip) => chip.lifeMs > 0);
  const room = () => SPRAY_CAPACITY - chips.length;
  if (ride.crashed && !state.burst) {
    const kept = chips.slice(Math.max(0, chips.length - (SPRAY_CAPACITY - CRASH_CHIPS)));
    for (let i = 0; i < CRASH_CHIPS; i++) kept.push(crashChip(ride, rand));
    return { chips: kept, owed: 0, burst: true };
  }
  if (phase !== 'riding' || ride.crashed) return { chips, owed: 0, burst: ride.crashed };
  if (ride.air !== null) return { chips, owed: 0, burst: false };
  const carve = Math.min(1, Math.abs(ride.vx) / CARVE_SPEED);
  const owed = state.owed + (BASE_RATE + CARVE_RATE * carve) * dt;
  const count = Math.min(Math.floor(owed), room());
  for (let i = 0; i < count; i++) chips.push(carveChip(ride, rand));
  return { chips, owed: owed - Math.floor(owed), burst: false };
}

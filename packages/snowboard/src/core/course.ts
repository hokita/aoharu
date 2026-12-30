import { crownSpot, type PineKind, pineKind } from './forest.ts';
import { KICKER, KICKER_HALF_FOOTPRINT, kickerSurface } from './kickerShape.ts';
import { centreHeading, centreX, rollerWave } from './terrain.ts';

export { KICKER };
export const SEGMENT_LENGTH = 40;
export const PISTE_HALF_WIDTH = 12;
export const POLE_SPACING = 10;
export const FOG_FAR = 120;

const SEGMENTS_BEHIND = 3;
const SEGMENTS_AHEAD = 3;
const PINES_PER_SIDE = 16;
const PINE_MARGIN = 3;
const FOREST_DEPTH = 24;
export const COURSE_HALF_WIDTH = PISTE_HALF_WIDTH + PINE_MARGIN + FOREST_DEPTH;
const EDGE_OFFSET = 0.5;
const FIRST_KICKER_SEGMENT = 2;
const KICKER_EVERY = 2;
const KICKER_EDGE_CLEARANCE = 1;
const ROCKS_PER_SIDE = 2;
export const MAX_ROCKS_PER_SEGMENT = ROCKS_PER_SIDE * 2;
const ROCK_EDGE_CLEARANCE = 2;
const ROCK_BAND = 8;
const ROCK_TRUNK_CLEARANCE = 1.2;
const ROCK_TRIES = 8;
const FLAT_BEFORE_KICKER = 6;
const FLAT_AFTER_LIP = 18;
const FLAT_EASE = 8;
export const NET_SECTION_LENGTH = 4;

type Spot = { x: number; z: number };
type Turned = Spot & { yaw: number };
type NetSection = Turned & { length: number };
type Pine = Spot & { scale: number; yaw: number; kind: PineKind };
type Rock = Spot & { scale: number; yaw: number };
export type SegmentItems = {
  pines: Pine[];
  poles: Spot[];
  nets: NetSection[];
  kickers: Turned[];
  rocks: Rock[];
};

const onPiste = <T extends Spot>(spot: T): T => ({ ...spot, x: spot.x + centreX(spot.z) });

export function kickerPoint(kicker: Turned, across: number, along: number): Spot {
  const cos = Math.cos(kicker.yaw);
  const sin = Math.sin(kicker.yaw);
  return { x: kicker.x + across * cos + along * sin, z: kicker.z - across * sin + along * cos };
}

function kickerLocal(kicker: Turned, x: number, z: number): { across: number; along: number } {
  const dx = x - kicker.x;
  const dz = z - kicker.z;
  const cos = Math.cos(kicker.yaw);
  const sin = Math.sin(kicker.yaw);
  return { across: dx * cos - dz * sin, along: dx * sin + dz * cos };
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function segmentWindow(z: number): { first: number; last: number } {
  const current = Math.floor(z / SEGMENT_LENGTH);
  return { first: current - SEGMENTS_BEHIND, last: current + SEGMENTS_AHEAD };
}

function pines(index: number, random: () => number): Pine[] {
  const start = index * SEGMENT_LENGTH;
  const kinds = seeded(index * 6151 + 53);
  return Array.from({ length: PINES_PER_SIDE * 2 }, (_, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    return {
      x: side * (PISTE_HALF_WIDTH + PINE_MARGIN + random() * FOREST_DEPTH),
      z: start + random() * SEGMENT_LENGTH,
      scale: 1.1 + random() * 0.9,
      yaw: random() * Math.PI * 2,
      kind: pineKind(kinds()),
    };
  });
}

function rocks(index: number, trees: Pine[]): Rock[] {
  const random = seeded(index * 3571 + 97);
  const start = index * SEGMENT_LENGTH;
  const placed: Rock[] = [];
  for (let i = 0; i < ROCKS_PER_SIDE * 2; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const scale = 0.6 + random() * 0.9;
    for (let attempt = 0; attempt < ROCK_TRIES; attempt++) {
      const rock = {
        x: side * (PISTE_HALF_WIDTH + ROCK_EDGE_CLEARANCE + random() * ROCK_BAND),
        z: start + random() * SEGMENT_LENGTH,
        scale,
        yaw: random() * Math.PI * 2,
      };
      const clear = trees.every(
        (pine) => Math.hypot(rock.x - pine.x, rock.z - pine.z) > ROCK_TRUNK_CLEARANCE * scale,
      );
      if (clear) {
        placed.push(rock);
        break;
      }
    }
  }
  return placed;
}

function kickers(index: number): Turned[] {
  if (index < FIRST_KICKER_SEGMENT || index % KICKER_EVERY !== 0) return [];
  const random = seeded(index * 104729 + 31);
  const room = PISTE_HALF_WIDTH - KICKER_HALF_FOOTPRINT - KICKER_EDGE_CLEARANCE;
  const along = SEGMENT_LENGTH - KICKER.length;
  const across = (random() * 2 - 1) * room;
  const tail = index * SEGMENT_LENGTH + random() * along;
  const middle = tail + KICKER.length / 2;
  const yaw = centreHeading(middle);
  const centre = { x: centreX(middle) + across, z: middle };
  return [
    {
      x: centre.x - (KICKER.length / 2) * Math.sin(yaw),
      z: centre.z - (KICKER.length / 2) * Math.cos(yaw),
      yaw,
    },
  ];
}

export function segmentItems(index: number): SegmentItems {
  const random = seeded(index * 7919 + 17);
  const start = index * SEGMENT_LENGTH;
  const trees = pines(index, random);
  return {
    pines: trees.map(onPiste),
    poles: Array.from({ length: SEGMENT_LENGTH / POLE_SPACING }, (_, i) =>
      onPiste({ x: -(PISTE_HALF_WIDTH + EDGE_OFFSET), z: start + i * POLE_SPACING }),
    ),
    nets: Array.from({ length: SEGMENT_LENGTH / NET_SECTION_LENGTH }, (_, i) =>
      netSection(start + i * NET_SECTION_LENGTH),
    ),
    kickers: kickers(index),
    rocks: rocks(index, trees).map(onPiste),
  };
}

function netSection(from: number): NetSection {
  const a = onPiste({ x: PISTE_HALF_WIDTH + EDGE_OFFSET, z: from });
  const b = onPiste({ x: PISTE_HALF_WIDTH + EDGE_OFFSET, z: from + NET_SECTION_LENGTH });
  return {
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    yaw: Math.atan2(b.x - a.x, b.z - a.z),
    length: Math.hypot(b.x - a.x, b.z - a.z),
  };
}

function kickersNear(z: number): Turned[] {
  const segment = Math.floor(z / SEGMENT_LENGTH);
  return [segment - 1, segment, segment + 1].flatMap(kickers);
}

function flatness(z: number): number {
  let flat = 0;
  for (const kicker of kickersNear(z)) {
    const lip = kickerPoint(kicker, 0, KICKER.length).z;
    const before = kicker.z - FLAT_BEFORE_KICKER - z;
    const after = z - (lip + FLAT_AFTER_LIP);
    const outside = Math.max(before, after, 0) / FLAT_EASE;
    const t = Math.min(outside, 1);
    flat = Math.max(flat, 1 - t * t * (3 - 2 * t));
  }
  return flat;
}

export function rollerHeight(z: number): number {
  return rollerWave(z) * (1 - flatness(z));
}

export function kickerHeight(x: number, z: number): number {
  return Math.max(
    0,
    ...kickersNear(z).map((kicker) => {
      const { across, along } = kickerLocal(kicker, x, z);
      return kickerSurface(across, along);
    }),
  );
}

export function groundHeight(x: number, z: number): number {
  return rollerHeight(z) + kickerHeight(x, z);
}

const NEAR_SEGMENTS_AHEAD = 1;
export const NEAR_SEGMENTS = NEAR_SEGMENTS_AHEAD + 1;
const SEGMENTS_BEHIND_IN_VIEW = 1;

export function spruceDetail(
  segment: number,
  bandStart: number,
  facingDownhill: boolean,
): 'near' | 'far' | 'none' {
  const ahead = segment - bandStart;
  if (facingDownhill && ahead < -SEGMENTS_BEHIND_IN_VIEW) return 'none';
  return ahead >= 0 && ahead <= NEAR_SEGMENTS_AHEAD ? 'near' : 'far';
}

export function pinesAround(z: number): { x: number; z: number; scale: number }[] {
  const segment = Math.floor(z / SEGMENT_LENGTH);
  return [segment - 1, segment, segment + 1].flatMap((i) => segmentItems(i).pines.map(crownSpot));
}

export function nearBandStart(eyeZ: number, riderZ: number): number {
  return Math.floor(Math.min(eyeZ, riderZ) / SEGMENT_LENGTH);
}

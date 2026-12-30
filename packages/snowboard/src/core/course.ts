import { crownSpot, type PineKind, pineKind } from './forest.ts';
import { KICKER, KICKER_HALF_FOOTPRINT, kickerSurface } from './kickerShape.ts';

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

type Spot = { x: number; z: number };
type Pine = Spot & { scale: number; yaw: number; kind: PineKind };
type Rock = Spot & { scale: number; yaw: number };
export type SegmentItems = {
  pines: Pine[];
  poles: Spot[];
  nets: Spot[];
  kickers: Spot[];
  rocks: Rock[];
};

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

function kickers(index: number): Spot[] {
  if (index < FIRST_KICKER_SEGMENT || index % KICKER_EVERY !== 0) return [];
  const random = seeded(index * 104729 + 31);
  const room = PISTE_HALF_WIDTH - KICKER_HALF_FOOTPRINT - KICKER_EDGE_CLEARANCE;
  const along = SEGMENT_LENGTH - KICKER.length;
  return [
    {
      x: (random() * 2 - 1) * room,
      z: index * SEGMENT_LENGTH + random() * along,
    },
  ];
}

export function segmentItems(index: number): SegmentItems {
  const random = seeded(index * 7919 + 17);
  const start = index * SEGMENT_LENGTH;
  const trees = pines(index, random);
  return {
    pines: trees,
    poles: Array.from({ length: SEGMENT_LENGTH / POLE_SPACING }, (_, i) => ({
      x: -(PISTE_HALF_WIDTH + EDGE_OFFSET),
      z: start + i * POLE_SPACING,
    })),
    nets: [{ x: PISTE_HALF_WIDTH + EDGE_OFFSET, z: start + SEGMENT_LENGTH / 2 }],
    kickers: kickers(index),
    rocks: rocks(index, trees),
  };
}

export function groundHeight(x: number, z: number): number {
  const segment = Math.floor(z / SEGMENT_LENGTH);
  return Math.max(
    0,
    ...segmentItems(segment).kickers.map((kicker) => kickerSurface(x - kicker.x, z - kicker.z)),
  );
}

export const NET_SECTION_LENGTH = 4;

export function netSections(net: Spot): Spot[] {
  const count = SEGMENT_LENGTH / NET_SECTION_LENGTH;
  const first = net.z - SEGMENT_LENGTH / 2 + NET_SECTION_LENGTH / 2;
  return Array.from({ length: count }, (_, i) => ({ x: net.x, z: first + i * NET_SECTION_LENGTH }));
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

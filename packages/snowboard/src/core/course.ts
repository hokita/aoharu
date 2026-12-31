import { byIndex } from './byIndex.ts';
import { crownSpot, type PineKind, pineKind } from './forest.ts';
import { KICKER, KICKER_HALF_FOOTPRINT, kickerSurface } from './kickerShape.ts';
import { RAILS, type RailKind } from './railShape.ts';
import { centreHeading, centreX, rollerWave } from './terrain.ts';

export { KICKER };
export const SEGMENT_LENGTH = 40;
export const PISTE_HALF_WIDTH = 12;
export const POLE_SPACING = 10;
export const FOG_FAR = 120;

const SEGMENTS_BEHIND = 3;
const SEGMENTS_AHEAD = 3;
const SEGMENTS_KEPT = 4 * (SEGMENTS_BEHIND + SEGMENTS_AHEAD);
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
const FIRST_RAIL_SEGMENT = 3;
const RAIL_EDGE_CLEARANCE = 3;
const FLAT_AROUND_RAIL = 6;
const RAIL_SEGMENT_MARGIN = 2;
export const NET_SECTION_LENGTH = 4;

type Spot = { x: number; z: number };
type Turned = Spot & { yaw: number };
type NetSection = Turned & { length: number };
type Pine = Spot & { scale: number; yaw: number; kind: PineKind };
type Rock = Spot & { scale: number; yaw: number };
export type Rail = Turned & { kind: RailKind };
export type SegmentItems = {
  pines: Pine[];
  poles: Spot[];
  nets: NetSection[];
  kickers: Turned[];
  rails: Rail[];
  rocks: Rock[];
};

const onPiste = <T extends Spot>(spot: T): T => ({ ...spot, x: spot.x + centreX(spot.z) });

export function featurePoint(kicker: Turned, across: number, along: number): Spot {
  const cos = Math.cos(kicker.yaw);
  const sin = Math.sin(kicker.yaw);
  return { x: kicker.x + across * cos + along * sin, z: kicker.z - across * sin + along * cos };
}

function featureLocal(kicker: Turned, x: number, z: number): { across: number; along: number } {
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

const kickers = byIndex(SEGMENTS_KEPT, (index: number): Turned[] => {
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
});

function railKind(index: number): RailKind | null {
  if (index < FIRST_RAIL_SEGMENT || index % 2 === 0) return null;
  return ((index - FIRST_RAIL_SEGMENT) / 2) % 2 === 0 ? 'box' : 'rail';
}

type Span = { from: number; to: number };
type PlacedRail = { rail: Rail; flat: Span };

function kickerFlat(kicker: Turned): Span {
  const lip = featurePoint(kicker, 0, KICKER.length).z;
  return { from: kicker.z - FLAT_BEFORE_KICKER, to: lip + FLAT_AFTER_LIP };
}

const placedRail = byIndex(SEGMENTS_KEPT, (index: number): PlacedRail | null => {
  const kind = railKind(index);
  if (!kind) return null;
  const { length } = RAILS[kind];
  const start = index * SEGMENT_LENGTH;
  const before = kickers(index - 1).map(kickerFlat)[0]?.to ?? start;
  const after = kickers(index + 1).map(kickerFlat)[0]?.from ?? start + 2 * SEGMENT_LENGTH;
  const random = seeded(index * 15485863 + 7);
  const across = (random() * 2 - 1) * (PISTE_HALF_WIDTH - RAIL_EDGE_CLEARANCE);
  const tail = Math.max(before + FLAT_AROUND_RAIL, start + RAIL_SEGMENT_MARGIN);
  const yaw = centreHeading(tail + length / 2);
  const end = tail + length + FLAT_AROUND_RAIL;
  const rail = { kind, x: centreX(tail) + across, z: tail, yaw };
  return { rail, flat: { from: before, to: after - end < 2 * FLAT_EASE ? after : end } };
});

export function kickersIn(index: number): readonly Spot[] {
  return kickers(index);
}

function rails(index: number): Rail[] {
  const placed = placedRail(index);
  return placed ? [placed.rail] : [];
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
    rails: rails(index),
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

const NEAR_SPAN = 3;

const firstNearSegment = (z: number) => Math.floor(z / SEGMENT_LENGTH) - 1;

export function railsNear(z: number): Rail[] {
  const segment = Math.floor(z / SEGMENT_LENGTH);
  return [segment - 1, segment, segment + 1].flatMap(rails);
}

export function railLocal(rail: Rail, x: number, z: number): { across: number; along: number } {
  return featureLocal(rail, x, z);
}

export function besideRails(x: number, z: number, clearance: number): Spot {
  let spot = { x, z };
  for (const rail of railsNear(z)) {
    const { length, width } = RAILS[rail.kind];
    const local = railLocal(rail, spot.x, spot.z);
    const reach = width / 2 + clearance;
    const alongside = local.along > -clearance && local.along < length + clearance;
    if (!alongside || Math.abs(local.across) >= reach) continue;
    const middle = railLocal(rail, centreX(spot.z), spot.z).across;
    spot = featurePoint(rail, middle >= local.across ? reach : -reach, local.along);
  }
  return spot;
}

function flatSpan(z: number, { from, to }: Span): number {
  const outside = Math.max(from - z, z - to, 0) / FLAT_EASE;
  const t = Math.min(outside, 1);
  return 1 - t * t * (3 - 2 * t);
}

function flatness(z: number): number {
  const first = firstNearSegment(z);
  let rolling = 1;
  for (let index = first; index < first + NEAR_SPAN; index++) {
    const flat = placedRail(index)?.flat;
    if (flat) rolling *= 1 - flatSpan(z, flat);
  }
  for (let index = first; index < first + NEAR_SPAN; index++) {
    for (const kicker of kickers(index)) rolling *= 1 - flatSpan(z, kickerFlat(kicker));
  }
  return 1 - rolling;
}

export function rollerHeight(z: number): number {
  return rollerWave(z) * (1 - flatness(z));
}

export function kickerHeight(x: number, z: number): number {
  const first = firstNearSegment(z);
  let highest = 0;
  for (let index = first; index < first + NEAR_SPAN; index++) {
    for (const kicker of kickers(index)) {
      const { across, along } = featureLocal(kicker, x, z);
      highest = Math.max(highest, kickerSurface(across, along));
    }
  }
  return highest;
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

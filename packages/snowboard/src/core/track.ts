import { groundHeight } from './course.ts';

type Vec3 = { x: number; y: number; z: number };

export type TrackInput = {
  position: Vec3;
  heading: number;
  edge: number;
  grounded: boolean;
  segment: number;
  skid: boolean;
};

type Sample = {
  x: number;
  y: number;
  z: number;
  heading: number;
  width: number;
  depth: number;
  lip: number;
  outward: number;
  grounded: boolean;
  segment: number;
  time: number;
};

type StripBuffers = {
  positions: Float32Array;
  alphas: Float32Array;
  shades: Float32Array;
  joins: Uint16Array;
  indices: Uint16Array;
};

export type Track = StripBuffers & { samples: Sample[]; capacity: number };

export type Strip = StripBuffers;

export const TRACK_SPACING = 0.25;
export const BOARD_WIDTH = 0.28;
export const TRACK_POINTS = 3;
const TRACK_ALPHA = 0.35;
const EDGE_DEEPENING = 0.5;
const SKID_WIDENING = 1.6;
const SKID_FAINTNESS = 0.5;
const GROOVE_SHARE = 0.7;

const EDGE_NARROWING = 0.6;
const LIFT = 0.01;
const INDICES_PER_JOIN = (TRACK_POINTS - 1) * 6;

function cut(input: TrackInput): Pick<Sample, 'width' | 'depth' | 'lip' | 'outward'> {
  const bite = Math.min(Math.abs(input.edge), 1);
  const outward = input.edge < 0 ? 1 : -1;
  if (input.skid) {
    return {
      width: BOARD_WIDTH * SKID_WIDENING,
      depth: TRACK_ALPHA * SKID_FAINTNESS,
      lip: 0,
      outward,
    };
  }
  return {
    width: BOARD_WIDTH * (1 - EDGE_NARROWING * bite),
    depth: TRACK_ALPHA * (1 + EDGE_DEEPENING * bite),
    lip: bite,
    outward,
  };
}

export function createTrack(capacity: number): Track {
  return {
    samples: [],
    capacity,
    positions: new Float32Array(capacity * TRACK_POINTS * 3),
    alphas: new Float32Array(capacity * TRACK_POINTS),
    shades: new Float32Array(capacity * TRACK_POINTS),
    joins: new Uint16Array(capacity),
    indices: new Uint16Array(capacity * INDICES_PER_JOIN),
  };
}

export function recordTrack(track: Track, input: TrackInput, now: number, seconds: number): void {
  const fresh = track.samples;
  while (fresh.length > 0 && now - (fresh[0]?.time ?? now) > seconds) fresh.shift();
  const last = fresh.at(-1);
  const { x, z } = input.position;
  const y = groundHeight(x, z);
  const moved = last ? Math.hypot(x - last.x, z - last.z) : Number.POSITIVE_INFINITY;
  if (moved >= TRACK_SPACING - 1e-9 || last?.segment !== input.segment) {
    const { heading, grounded, segment } = input;
    fresh.push({ x, y, z, heading, ...cut(input), grounded, segment, time: now });
  }
}

const joined = (a: Sample, b: Sample) => a.grounded && b.grounded && a.segment === b.segment;

function writeSample(track: Track, sample: Sample, i: number, now: number, seconds: number) {
  const rightX = -Math.cos(sample.heading);
  const rightZ = Math.sin(sample.heading);
  const y = sample.y + LIFT;
  const half = sample.width / 2;
  const groove = sample.width * GROOVE_SHARE;
  const lipOnRight = sample.outward > 0;
  const boundary = lipOnRight ? -half + groove : half - groove;
  const fade = sample.depth * (1 - (now - sample.time) / seconds);
  for (let k = 0; k < TRACK_POINTS; k++) {
    const vertex = i * TRACK_POINTS + k;
    const offset = k === 0 ? -half : k === 1 ? boundary : half;
    track.positions[vertex * 3] = sample.x + rightX * offset;
    track.positions[vertex * 3 + 1] = y;
    track.positions[vertex * 3 + 2] = sample.z + rightZ * offset;
    track.alphas[vertex] = fade;
    const lipPoint = lipOnRight ? k === TRACK_POINTS - 1 : k === 0;
    track.shades[vertex] = lipPoint ? sample.lip : 0;
  }
}

function writeJoin(track: Track, join: number, at: number) {
  const a = join * TRACK_POINTS;
  const b = a + TRACK_POINTS;
  const out = track.indices;
  for (let band = 0; band < TRACK_POINTS - 1; band++) {
    const index = at * INDICES_PER_JOIN + band * 6;
    out[index] = a + band;
    out[index + 1] = a + band + 1;
    out[index + 2] = b + band;
    out[index + 3] = a + band + 1;
    out[index + 4] = b + band + 1;
    out[index + 5] = b + band;
  }
}

export function trackStrip(track: Track, now: number, seconds: number): Strip {
  const first = Math.max(0, track.samples.length - track.capacity);
  const count = track.samples.length - first;
  let joins = 0;
  for (let i = 0; i < count; i++) {
    const sample = track.samples[first + i];
    if (!sample) continue;
    writeSample(track, sample, i, now, seconds);
    const next = track.samples[first + i + 1];
    if (next && i + 1 < count && joined(sample, next)) {
      track.joins[joins] = i;
      writeJoin(track, i, joins);
      joins += 1;
    }
  }
  return {
    positions: track.positions.subarray(0, count * TRACK_POINTS * 3),
    alphas: track.alphas.subarray(0, count * TRACK_POINTS),
    shades: track.shades.subarray(0, count * TRACK_POINTS),
    joins: track.joins.subarray(0, joins),
    indices: track.indices.subarray(0, joins * INDICES_PER_JOIN),
  };
}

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

export type Track = { samples: Sample[] };

export type Strip = {
  positions: Float32Array;
  alphas: Float32Array;
  shades: Float32Array;
  joins: number[];
};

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

export function createTrack(): Track {
  return { samples: [] };
}

export function recordTrack(track: Track, input: TrackInput, now: number, seconds: number): void {
  const fresh = track.samples.filter((sample) => now - sample.time <= seconds);
  const last = fresh.at(-1);
  const { x, z } = input.position;
  const y = groundHeight(x, z);
  const moved = last ? Math.hypot(x - last.x, z - last.z) : Number.POSITIVE_INFINITY;
  if (moved >= TRACK_SPACING - 1e-9 || last?.segment !== input.segment) {
    const { heading, grounded, segment } = input;
    fresh.push({ x, y, z, heading, ...cut(input), grounded, segment, time: now });
  }
  track.samples = fresh;
}

const joined = (a: Sample, b: Sample) => a.grounded && b.grounded && a.segment === b.segment;

export function trackStrip(track: Track, now: number, seconds: number): Strip {
  const samples = track.samples;
  const positions = new Float32Array(samples.length * TRACK_POINTS * 3);
  const alphas = new Float32Array(samples.length * TRACK_POINTS);
  const shades = new Float32Array(samples.length * TRACK_POINTS);
  const joins: number[] = [];
  samples.forEach((sample, i) => {
    const right = { x: -Math.cos(sample.heading), z: Math.sin(sample.heading) };
    const y = sample.y + LIFT;
    const half = sample.width / 2;
    const lipOnRight = sample.outward > 0;
    const boundary = lipOnRight
      ? -half + sample.width * GROOVE_SHARE
      : half - sample.width * GROOVE_SHARE;
    [-half, boundary, half].forEach((offset, k) => {
      positions.set(
        [sample.x + right.x * offset, y, sample.z + right.z * offset],
        (i * TRACK_POINTS + k) * 3,
      );
    });
    const fade = sample.depth * (1 - (now - sample.time) / seconds);
    alphas.set([fade, fade, fade], i * TRACK_POINTS);
    shades.set(sample.outward > 0 ? [0, 0, sample.lip] : [sample.lip, 0, 0], i * TRACK_POINTS);
    const next = samples[i + 1];
    if (next && joined(sample, next)) joins.push(i);
  });
  return { positions, alphas, shades, joins };
}

export function stripIndices(joins: readonly number[], first: number): number[] {
  const indices: number[] = [];
  for (const join of joins) {
    if (join < first) continue;
    const a = (join - first) * TRACK_POINTS;
    const b = a + TRACK_POINTS;
    for (let band = 0; band < TRACK_POINTS - 1; band++) {
      indices.push(a + band, a + band + 1, b + band, a + band + 1, b + band + 1, b + band);
    }
  }
  return indices;
}

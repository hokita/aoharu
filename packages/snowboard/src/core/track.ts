import { groundHeight } from './course.ts';

type Vec3 = { x: number; y: number; z: number };

export type TrackInput = {
  position: Vec3;
  heading: number;
  edge: number;
  grounded: boolean;
  segment: number;
};

type Sample = {
  x: number;
  y: number;
  z: number;
  heading: number;
  width: number;
  grounded: boolean;
  segment: number;
  time: number;
};

export type Track = { samples: Sample[] };

export type Strip = { positions: Float32Array; alphas: Float32Array; joins: number[] };

export const TRACK_SECONDS = 4;
export const TRACK_SPACING = 0.25;
export const BOARD_WIDTH = 0.28;
const TRACK_ALPHA = 0.35;

const EDGE_NARROWING = 0.6;
const LIFT = 0.01;

export function createTrack(): Track {
  return { samples: [] };
}

export function recordTrack(track: Track, input: TrackInput, now: number): void {
  const fresh = track.samples.filter((sample) => now - sample.time <= TRACK_SECONDS);
  const last = fresh.at(-1);
  const { x, z } = input.position;
  const y = groundHeight(x, z);
  const moved = last ? Math.hypot(x - last.x, z - last.z) : Number.POSITIVE_INFINITY;
  if (moved >= TRACK_SPACING - 1e-9 || last?.segment !== input.segment) {
    const width = BOARD_WIDTH * (1 - EDGE_NARROWING * Math.min(Math.abs(input.edge), 1));
    const { heading, grounded, segment } = input;
    fresh.push({ x, y, z, heading, width, grounded, segment, time: now });
  }
  track.samples = fresh;
}

const joined = (a: Sample, b: Sample) => a.grounded && b.grounded && a.segment === b.segment;

export function trackStrip(track: Track, now: number): Strip {
  const samples = track.samples;
  const positions = new Float32Array(samples.length * 6);
  const alphas = new Float32Array(samples.length * 2);
  const joins: number[] = [];
  samples.forEach((sample, i) => {
    const half = sample.width / 2;
    const across = { x: -Math.cos(sample.heading) * half, z: Math.sin(sample.heading) * half };
    const y = sample.y + LIFT;
    positions.set(
      [sample.x - across.x, y, sample.z - across.z, sample.x + across.x, y, sample.z + across.z],
      i * 6,
    );
    const fade = TRACK_ALPHA * (1 - (now - sample.time) / TRACK_SECONDS);
    alphas.set([fade, fade], i * 2);
    const next = samples[i + 1];
    if (next && joined(sample, next)) joins.push(i);
  });
  return { positions, alphas, joins };
}

import { mixSeed, seeded } from './random';
import {
  CHUNK_LENGTH,
  FULL_DENSITY_CHUNK,
  HALF_WIDTH,
  LANE_FREQ_MAX,
  LANE_FREQ_MIN,
  LANE_SWING,
  LANE_WIDTH,
  MAX_DENSITY,
  MIN_DENSITY,
  OPEN_CHUNKS,
  RAMP_START_CHUNK,
  ROCK_R,
  RUNWAY,
  TREE_R,
  TREE_SHARE,
  VIEW_AHEAD,
} from './tuning';

export interface Obstacle {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly kind: 'tree' | 'rock';
}

export function chunkStart(index: number): number {
  return RUNWAY + index * CHUNK_LENGTH;
}

export function chunkIndexAt(z: number): number {
  return Math.floor((z - RUNWAY) / CHUNK_LENGTH);
}

function densityAt(index: number): number {
  if (index < OPEN_CHUNKS) return 0;
  const k = Math.min(
    Math.max(index - RAMP_START_CHUNK, 0) / (FULL_DENSITY_CHUNK - RAMP_START_CHUNK),
    1,
  );
  return Math.round(MIN_DENSITY + k * (MAX_DENSITY - MIN_DENSITY));
}

function laneCentre(seed: number, index: number): number {
  const next = seeded(mixSeed(seed, -1));
  const phase = next() * Math.PI * 2;
  const freq = LANE_FREQ_MIN + next() * (LANE_FREQ_MAX - LANE_FREQ_MIN);
  return LANE_SWING * Math.sin(phase + index * freq);
}

function obstacleX(lane: number, r: number, u: number): number {
  const leftEnd = lane - LANE_WIDTH / 2 - r;
  const rightStart = lane + LANE_WIDTH / 2 + r;
  const left = Math.max(0, leftEnd + HALF_WIDTH);
  const right = Math.max(0, HALF_WIDTH - rightStart);
  const pick = u * (left + right);
  return pick < left ? -HALF_WIDTH + pick : rightStart + (pick - left);
}

const CACHED_CHUNKS = 16;
const cache = new Map<number, readonly Obstacle[]>();
let cachedSeed: number | null = null;
const NO_CHUNK: readonly Obstacle[] = Object.freeze([]);

export function chunkAt(seed: number, index: number): readonly Obstacle[] {
  if (index < 0) return NO_CHUNK;
  if (seed !== cachedSeed) {
    cache.clear();
    cachedSeed = seed;
  }
  const hit = cache.get(index);
  if (hit !== undefined) return hit;
  const chunk = Object.freeze(buildChunk(seed, index).map((obstacle) => Object.freeze(obstacle)));
  cache.set(index, chunk);
  if (cache.size > CACHED_CHUNKS) cache.delete(cache.keys().next().value ?? index);
  return chunk;
}

function buildChunk(seed: number, index: number): Obstacle[] {
  const next = seeded(mixSeed(seed, index));
  const lane = laneCentre(seed, index);
  const start = chunkStart(index);
  return Array.from({ length: densityAt(index) }, () => {
    const kind = next() < TREE_SHARE ? 'tree' : 'rock';
    const r = kind === 'tree' ? TREE_R : ROCK_R;
    const z = start + r + next() * (CHUNK_LENGTH - 2 * r);
    return { x: obstacleX(lane, r, next()), z, r, kind };
  });
}

export function visibleChunks(seed: number, z: number): (readonly Obstacle[])[] {
  const first = chunkIndexAt(z) - 1;
  const last = chunkIndexAt(z + VIEW_AHEAD) + 1;
  return Array.from({ length: last - first + 1 }, (_, i) => chunkAt(seed, first + i));
}

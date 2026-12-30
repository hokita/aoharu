export const SNOW_TILE_METERS = 1;
export const SNOW_TILE_PIXELS = 256;
export const RIDGES_PER_TILE = 14;
const RIDGE_RELIEF = 0.006;
const RIDGE_SHARPNESS = 0.7;
const GRAIN_RELIEF = 0.002;
const WOBBLE_PIXELS = 1.5;
const WOBBLE_CELLS = 4;
const GRAIN_OCTAVES = [
  { cells: 64, weight: 0.6, seed: 3 },
  { cells: 128, weight: 0.4, seed: 5 },
];
const WOBBLE_SEED = 7;

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 0x100000000;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (value: number, period: number) => ((value % period) + period) % period;

function tilingNoise(x: number, y: number, cells: number, seed: number): number {
  const fx = (x / SNOW_TILE_PIXELS) * cells;
  const fy = (y / SNOW_TILE_PIXELS) * cells;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = smooth(fx - x0);
  const ty = smooth(fy - y0);
  const corner = (i: number, j: number) => hash(wrap(i, cells), wrap(j, cells), seed);
  const top = corner(x0, y0) + (corner(x0 + 1, y0) - corner(x0, y0)) * tx;
  const bottom = corner(x0, y0 + 1) + (corner(x0 + 1, y0 + 1) - corner(x0, y0 + 1)) * tx;
  return top + (bottom - top) * ty;
}

function ridge(u: number): number {
  return Math.sin(Math.PI * wrap(u, 1)) ** RIDGE_SHARPNESS;
}

function grain(x: number, y: number): number {
  const sum = GRAIN_OCTAVES.reduce(
    (total, { cells, weight, seed }) => total + weight * tilingNoise(x, y, cells, seed),
    0,
  );
  return (sum - 0.5) * GRAIN_RELIEF;
}

export function heightField(ridgesPerTile: number): Float32Array {
  const size = SNOW_TILE_PIXELS;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const wobble = (tilingNoise(x, y, WOBBLE_CELLS, WOBBLE_SEED) - 0.5) * 2 * WOBBLE_PIXELS;
      const ridged = ridgesPerTile > 0 ? ridge(((x + wobble) * ridgesPerTile) / size) : 0;
      heights[y * size + x] = ridged * RIDGE_RELIEF + grain(x, y);
    }
  }
  return heights;
}

export function surfaceNormals(heights: Float32Array): Float32Array {
  const size = SNOW_TILE_PIXELS;
  const span = (2 * SNOW_TILE_METERS) / size;
  const normals = new Float32Array(size * size * 3);
  const at = (x: number, y: number) => heights[wrap(y, size) * size + wrap(x, size)] ?? 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) / span;
      const dy = (at(x, y + 1) - at(x, y - 1)) / span;
      const length = Math.hypot(dx, dy, 1);
      normals.set([-dx / length, -dy / length, 1 / length], (y * size + x) * 3);
    }
  }
  return normals;
}

export const GLINT_DENSITY = 0.004;

export function glintAt(x: number, y: number): boolean {
  return hash(x, y, 0) < GLINT_DENSITY;
}

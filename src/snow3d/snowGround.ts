import {
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { HALF_WIDTH, VIEW_AHEAD } from '../core/snow/tuning';
import type { Look } from './look';

export const SNOW_TEXTURE_SIZE = 256;
const GROUND_WIDTH = 60;
const GROUND_LENGTH = 260;
const RISE_STEPS = 6;
const TILE_M = 8;
const BANK_START = HALF_WIDTH + 0.15;
const BANK_PEAK = HALF_WIDTH + 0.75;
const BANK_HEIGHT = 0.8;
const BANK_REST = 0.6;
const BANK_SETTLE_M = 1.6;
const BANK_SHADE = 0xaec4e0;
const SNOW_BASE: Rgb = [247, 250, 253];
const DRIFT_TINT: Rgb = [196, 214, 236];
const DRIFT_STRENGTH = 0.22;
const DRIFTS = 70;
const SPARKLES = 900;
const SPARKLE_SHADE: Rgb = [214, 224, 238];
const SPARKLE_WHITE: Rgb = [255, 255, 255];
const PATTERN_SEED = 7;

type Rgb = [number, number, number];

interface BankPoint {
  away: number;
  height: number;
  shade: number;
}

function smoothstep(k: number): number {
  return k * k * (3 - 2 * k);
}

function steepness(k: number): number {
  return 4 * k * (1 - k);
}

const BANK_PROFILE: readonly BankPoint[] = [
  ...Array.from({ length: RISE_STEPS + 1 }, (_, step) => ({
    away: BANK_START + ((BANK_PEAK - BANK_START) * step) / RISE_STEPS,
    height: BANK_HEIGHT * smoothstep(step / RISE_STEPS),
    shade: steepness(step / RISE_STEPS),
  })),
  { away: BANK_PEAK + BANK_SETTLE_M, height: BANK_REST, shade: 0 },
  { away: GROUND_WIDTH / 2, height: BANK_REST, shade: 0 },
];

export function bankHeight(x: number): number {
  const away = Math.abs(x);
  if (away <= BANK_START) return 0;
  const upper = BANK_PROFILE.findIndex((point) => point.away >= away);
  if (upper === -1) return BANK_REST;
  const low = BANK_PROFILE[upper - 1];
  const high = BANK_PROFILE[upper];
  return low.height + ((high.height - low.height) * (away - low.away)) / (high.away - low.away);
}

export function groundOffset(z: number): number {
  return (z / TILE_M) % 1;
}

function patternRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function wrappedDistance(a: number, b: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, SNOW_TEXTURE_SIZE - d);
}

function driftCover(random: () => number): Float32Array {
  const size = SNOW_TEXTURE_SIZE;
  const cover = new Float32Array(size * size);
  for (let i = 0; i < DRIFTS; i++) {
    const cx = random() * size;
    const cy = random() * size;
    const radius = 10 + random() * 34;
    for (let row = 0; row < size; row++) {
      const dy = wrappedDistance(row, cy);
      if (dy > radius) continue;
      for (let column = 0; column < size; column++) {
        const d = Math.hypot(wrappedDistance(column, cx), dy);
        if (d < radius) {
          const at = row * size + column;
          cover[at] = 1 - (1 - cover[at]) * (1 - DRIFT_STRENGTH * (1 - d / radius));
        }
      }
    }
  }
  return cover;
}

export function snowPixels(): Uint8Array {
  const size = SNOW_TEXTURE_SIZE;
  const random = patternRandom(PATTERN_SEED);
  const cover = driftCover(random);
  const pixels = new Uint8Array(size * size * 4);
  for (let at = 0; at < size * size; at++) {
    for (let k = 0; k < 3; k++) {
      pixels[at * 4 + k] = Math.round(SNOW_BASE[k] + (DRIFT_TINT[k] - SNOW_BASE[k]) * cover[at]);
    }
    pixels[at * 4 + 3] = 255;
  }
  for (let i = 0; i < SPARKLES; i++) {
    const at = Math.floor(random() * size) * size + Math.floor(random() * size);
    const tint = random() < 0.5 ? SPARKLE_SHADE : SPARKLE_WHITE;
    pixels.set(tint, at * 4);
  }
  return pixels;
}

function snowTexture(): DataTexture {
  const texture = new DataTexture(snowPixels(), SNOW_TEXTURE_SIZE, SNOW_TEXTURE_SIZE);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(GROUND_WIDTH / TILE_M, GROUND_LENGTH / TILE_M);
  texture.colorSpace = SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export interface SnowGround {
  mesh: Mesh;
  follow(z: number): void;
  dispose(): void;
}

function bankedPlane(): BufferGeometry {
  const sides = [...BANK_PROFILE].reverse().map((point) => ({ ...point, away: -point.away }));
  const columns = [...sides, ...BANK_PROFILE];
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const white = new Color(0xffffff);
  const shade = new Color(BANK_SHADE);
  for (const point of columns) {
    const x = point.away;
    const tint = white.clone().lerp(shade, point.shade);
    for (const [z, v] of [
      [-GROUND_LENGTH / 2, 1],
      [GROUND_LENGTH / 2, 0],
    ]) {
      positions.push(x, bankHeight(x), z);
      uvs.push(x / GROUND_WIDTH + 0.5, v);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const index: number[] = [];
  for (let column = 0; column < columns.length - 1; column++) {
    const far = column * 2;
    index.push(far, far + 1, far + 2, far + 2, far + 1, far + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

export function createSnowGround(look: Look): SnowGround {
  const map = look === 'stage1' ? snowTexture() : null;
  const geometry =
    look === 'stage1'
      ? bankedPlane()
      : new PlaneGeometry(GROUND_WIDTH, GROUND_LENGTH).rotateX(-Math.PI / 2);
  const mesh = new Mesh(
    geometry,
    new MeshLambertMaterial({ color: 0xffffff, map, vertexColors: look === 'stage1' }),
  );
  return {
    mesh,
    follow(z) {
      mesh.position.z = -z - VIEW_AHEAD / 2;
      if (map !== null) map.offset.y = groundOffset(z);
    },
    dispose() {
      map?.dispose();
    },
  };
}

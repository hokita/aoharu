import {
  DataTexture,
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
const BANK_COLUMNS = 40;
const TILE_M = 8;
const BANK_START = HALF_WIDTH + 0.15;
const BANK_PEAK = HALF_WIDTH + 1;
const BANK_HEIGHT = 0.6;
const BANK_REST = 0.42;
const BANK_SETTLE_M = 1.6;
const SNOW_BASE: Rgb = [247, 250, 253];
const DRIFT_TINT: Rgb = [196, 214, 236];
const DRIFT_STRENGTH = 0.22;
const DRIFTS = 70;
const SPARKLES = 900;
const SPARKLE_SHADE: Rgb = [214, 224, 238];
const SPARKLE_WHITE: Rgb = [255, 255, 255];
const PATTERN_SEED = 7;

type Rgb = [number, number, number];

function smoothstep(k: number): number {
  return k * k * (3 - 2 * k);
}

export function bankHeight(x: number): number {
  const away = Math.abs(x);
  if (away <= BANK_START) return 0;
  if (away <= BANK_PEAK)
    return BANK_HEIGHT * smoothstep((away - BANK_START) / (BANK_PEAK - BANK_START));
  const settled = Math.min((away - BANK_PEAK) / BANK_SETTLE_M, 1);
  return BANK_HEIGHT + (BANK_REST - BANK_HEIGHT) * settled;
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

function bankedPlane(): PlaneGeometry {
  const geometry = new PlaneGeometry(GROUND_WIDTH, GROUND_LENGTH, BANK_COLUMNS, 1);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setY(i, bankHeight(position.getX(i)));
  geometry.computeVertexNormals();
  return geometry;
}

export function createSnowGround(look: Look): SnowGround {
  const map = look === 'stage1' ? snowTexture() : null;
  const geometry =
    look === 'stage1'
      ? bankedPlane()
      : new PlaneGeometry(GROUND_WIDTH, GROUND_LENGTH).rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ color: 0xffffff, map }));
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

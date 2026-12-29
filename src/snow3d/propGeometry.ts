import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SNOW = 0xffffff;
const PINE = 0x2f7d4f;
const TRUNK = 0x6b4a32;
const ROCK = 0x8a96a8;
const ROCK_SNOW = 0xd5e1ee;
const ROCK_RADIUS = 0.8;
const ROCK_LUMP_MIN = 0.86;
const ROCK_LUMP_RANGE = 0.24;
const SNOW_FACING_UP = 0.8;
const CAP_RADIUS = 0.46;
const CAP_HEIGHT = 0.42;
const CAP_LIFT = 0.01;
const TIER_SEGMENTS = 7;

export interface Tier {
  radius: number;
  height: number;
  base: number;
}

const TOP_TIER: Tier = { radius: 0.52, height: 0.95, base: 2.1 };
export const NEAR_TREE_TIERS: readonly Tier[] = [
  { radius: 1.0, height: 1.2, base: 0.75 },
  { radius: 0.78, height: 1.05, base: 1.45 },
  TOP_TIER,
];
const TREE_FOOT = 0.75;
const APEX = TOP_TIER.base + TOP_TIER.height;

function painted(geometry: BufferGeometry, color: number): BufferGeometry {
  const flat = geometry.index === null ? geometry : geometry.toNonIndexed();
  const tint = new Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([tint.r, tint.g, tint.b], i * 3);
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  flat.deleteAttribute('uv');
  return flat;
}

function openCone(radius: number, height: number, segments: number, base: number) {
  return new ConeGeometry(radius, height, segments, 1, true).translate(0, base + height / 2, 0);
}

function snowCap({ radius, height, base }: Tier, segments: number): BufferGeometry {
  const capHeight = height * CAP_HEIGHT;
  const capBase = base + height - capHeight + CAP_LIFT;
  return painted(openCone(radius * CAP_RADIUS, capHeight, segments, capBase), SNOW);
}

function trunk(radialSegments: number): BufferGeometry {
  return painted(
    new CylinderGeometry(0.13, 0.17, 0.8, radialSegments, 1, true).translate(0, 0.4, 0),
    TRUNK,
  );
}

export function nearTree(): BufferGeometry {
  return mergeGeometries([
    trunk(5),
    ...NEAR_TREE_TIERS.map((tier) =>
      painted(openCone(tier.radius, tier.height, TIER_SEGMENTS, tier.base), PINE),
    ),
    snowCap(TOP_TIER, TIER_SEGMENTS),
  ]);
}

export function farTree(): BufferGeometry {
  return mergeGeometries([
    trunk(4),
    painted(openCone(0.95, APEX - TREE_FOOT, 6, TREE_FOOT), PINE),
    snowCap(TOP_TIER, 6),
  ]);
}

function lumpiness(point: Vector3): number {
  const [x, y, z] = point.toArray().map((value) => Math.round(value * 100));
  const wave = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return wave - Math.floor(wave);
}

function faceNormalY(position: BufferAttribute, first: number): number {
  const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, first + k));
  return new Vector3().crossVectors(b.sub(a), c.sub(a)).normalize().y;
}

export function snowyRock(): BufferGeometry {
  const geometry = new DodecahedronGeometry(ROCK_RADIUS, 0);
  geometry.deleteAttribute('uv');
  const position = geometry.getAttribute('position');
  if (!(position instanceof BufferAttribute)) throw new Error('rock positions are interleaved');
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    point.multiplyScalar(ROCK_LUMP_MIN + ROCK_LUMP_RANGE * lumpiness(point));
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  const snow = new Color(ROCK_SNOW);
  const rock = new Color(ROCK);
  const colors = new Float32Array(position.count * 3);
  for (let face = 0; face < position.count; face += 3) {
    const tint = faceNormalY(position, face) > SNOW_FACING_UP ? snow : rock;
    for (let k = 0; k < 3; k++) colors.set([tint.r, tint.g, tint.b], (face + k) * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

export function plainTree(): BufferGeometry {
  return mergeGeometries([
    painted(new ConeGeometry(0.85, 2.6, 7).translate(0, 1.85, 0), PINE),
    painted(new CylinderGeometry(0.14, 0.18, 0.6, 6).translate(0, 0.3, 0), TRUNK),
  ]);
}

export function plainRock(): BufferGeometry {
  return painted(new DodecahedronGeometry(ROCK_RADIUS, 0), ROCK);
}

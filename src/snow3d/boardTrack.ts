import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial } from 'three';
import type { Ride } from '../core/snow/ride';

export const TRACK_POINTS = 17;
export const TRACK_STEP_M = 0.35;
const TRACK_HALF_WIDTH = 0.13;
const TAIL_WIDTH = 0.6;
const TRACK_LIFT = 0.015;
const TRACK_TINT = 0xb9c9de;
const TRACK_OPACITY = 0.55;
const QUADS = TRACK_POINTS - 1;
const FADE_POINTS = 3;

interface TrackPoint {
  x: number;
  z: number;
  piece: number;
}

export interface Track {
  points: readonly TrackPoint[];
  piece: number;
  lifted: boolean;
}

export interface TrackInput {
  x: number;
  z: number;
  grounded: boolean;
}

export function boardOnSnow(ride: Ride): boolean {
  return !ride.crashed && ride.air === null && ride.y === 0;
}

export function trackStart(): Track {
  return { points: [], piece: 0, lifted: false };
}

export function trackStep(track: Track, { x, z, grounded }: TrackInput): Track {
  const head = track.points[0];
  if (head !== undefined && z < head.z) return trackStep(trackStart(), { x, z, grounded });
  if (!grounded) return { ...track, lifted: true };
  const piece = track.lifted ? track.piece + 1 : track.piece;
  const point = { x, z, piece };
  if (head !== undefined && head.piece === piece && z - head.z < TRACK_STEP_M) {
    return { ...track, lifted: false };
  }
  return { points: [point, ...track.points].slice(0, TRACK_POINTS), piece, lifted: false };
}

export interface TrackStrip {
  positions: Float32Array;
  quads: number;
}

function halfWidthAt(index: number): number {
  return TRACK_HALF_WIDTH * (TAIL_WIDTH + (1 - TAIL_WIDTH) * (1 - index / TRACK_POINTS));
}

function heading(points: readonly TrackPoint[], i: number): [number, number] {
  const point = points[i];
  const next = points[i + 1];
  if (next !== undefined && next.piece === point.piece) return [next.x - point.x, next.z - point.z];
  const previous = points[i - 1];
  if (previous !== undefined && previous.piece === point.piece) {
    return [point.x - previous.x, point.z - previous.z];
  }
  return [0, -1];
}

function edgesAt(points: readonly TrackPoint[], i: number): number[] {
  const { x, z } = points[i];
  const [dx, dz] = heading(points, i);
  const scale = halfWidthAt(i) / (Math.hypot(dx, dz) || 1);
  const nx = -dz * scale;
  const nz = dx * scale;
  return [x + nx, TRACK_LIFT, -(z + nz), x - nx, TRACK_LIFT, -(z - nz)];
}

export function trackStrip(track: Track): TrackStrip {
  const positions = new Float32Array(QUADS * 4 * 3);
  const { points } = track;
  const quads = Math.max(0, points.length - 1);
  for (let i = 0; i < quads; i++) {
    if (points[i].piece !== points[i + 1].piece) continue;
    positions.set([...edgesAt(points, i), ...edgesAt(points, i + 1)], i * 12);
  }
  return { positions, quads };
}

function fadeFromBoard(): BufferAttribute {
  const rgba = new Float32Array(QUADS * 4 * 4).fill(1);
  for (let quad = 0; quad < QUADS; quad++) {
    for (let corner = 0; corner < 4; corner++) {
      const point = quad + (corner < 2 ? 0 : 1);
      rgba[(quad * 4 + corner) * 4 + 3] = Math.min(1, point / FADE_POINTS);
    }
  }
  return new BufferAttribute(rgba, 4);
}

export interface BoardTrack {
  mesh: Mesh;
  update(input: TrackInput): void;
}

export function createBoardTrack(): BoardTrack {
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(QUADS * 4 * 3), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', fadeFromBoard());
  const index: number[] = [];
  for (let quad = 0; quad < QUADS; quad++) {
    const a = quad * 4;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(index);
  const material = new MeshBasicMaterial({
    color: TRACK_TINT,
    transparent: true,
    opacity: TRACK_OPACITY,
    vertexColors: true,
    side: DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  let track = trackStart();
  return {
    mesh,
    update(input) {
      const next = trackStep(track, input);
      const moved = next.points !== track.points;
      track = next;
      if (!moved) return;
      const strip = trackStrip(track);
      position.copyArray(strip.positions);
      position.needsUpdate = true;
      geometry.setDrawRange(0, strip.quads * 6);
      mesh.visible = strip.quads > 0;
    },
  };
}

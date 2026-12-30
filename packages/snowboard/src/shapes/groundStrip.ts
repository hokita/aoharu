import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';

import type { GroundRow } from '../core/groundRows.ts';

export type Strip = {
  edges: (row: GroundRow) => { left: number; right: number };
  uOrigin: (row: GroundRow) => number;
  lift: number;
  uvSize: { across: number; along: number };
};

const INDICES_PER_ROW = 6;
const corner = new Vector3();
const bounds = new Box3();

export function groundStrip(rows: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const vertices = (rows + 1) * 2;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(vertices * 3), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(vertices * 2), 2));
  const indices: number[] = [];
  for (let row = 0; row < rows; row++) {
    const left = row * 2;
    indices.push(left, left + 2, left + 1, left + 1, left + 2, left + 3);
  }
  geometry.setIndex(indices);
  return geometry;
}

function facing(rise: number): { y: number; z: number } {
  const length = Math.hypot(1, rise);
  return { y: 1 / length, z: -rise / length };
}

export function layStrip(geometry: BufferGeometry, strip: Strip, rows: readonly GroundRow[]) {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  bounds.makeEmpty();
  rows.forEach((ground, row) => {
    const { z } = ground;
    const y = ground.height + strip.lift;
    const { left, right } = strip.edges(ground);
    const origin = strip.uOrigin(ground);
    const v = -z / strip.uvSize.along;
    const up = facing(ground.rise);
    position.setXYZ(row * 2, left, y, z);
    position.setXYZ(row * 2 + 1, right, y, z);
    bounds.expandByPoint(corner.set(left, y, z)).expandByPoint(corner.set(right, y, z));
    normal.setXYZ(row * 2, 0, up.y, up.z);
    normal.setXYZ(row * 2 + 1, 0, up.y, up.z);
    uv.setXY(row * 2, (left - origin) / strip.uvSize.across, v);
    uv.setXY(row * 2 + 1, (right - origin) / strip.uvSize.across, v);
  });
  position.needsUpdate = true;
  normal.needsUpdate = true;
  uv.needsUpdate = true;
  geometry.setDrawRange(0, (rows.length - 1) * INDICES_PER_ROW);
  geometry.boundingSphere = bounds.getBoundingSphere(geometry.boundingSphere ?? new Sphere());
}

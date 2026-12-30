import { BufferAttribute, BufferGeometry } from 'three';

import { rollerHeight } from '../core/course.ts';

export type Strip = {
  edges: (z: number) => { left: number; right: number };
  uOrigin: (z: number) => number;
  lift: number;
  uvSize: { across: number; along: number };
};

export function groundStrip(rows: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const vertices = (rows + 1) * 2;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(vertices * 2), 2));
  const indices: number[] = [];
  for (let row = 0; row < rows; row++) {
    const left = row * 2;
    indices.push(left, left + 2, left + 1, left + 1, left + 2, left + 3);
  }
  geometry.setIndex(indices);
  return geometry;
}

export function layStrip(geometry: BufferGeometry, strip: Strip, start: number, length: number) {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const rows = position.count / 2 - 1;
  for (let row = 0; row <= rows; row++) {
    const z = start + (row / rows) * length;
    const y = rollerHeight(z) + strip.lift;
    const { left, right } = strip.edges(z);
    const origin = strip.uOrigin(z);
    const v = -z / strip.uvSize.along;
    position.setXYZ(row * 2, left, y, z);
    position.setXYZ(row * 2 + 1, right, y, z);
    uv.setXY(row * 2, (left - origin) / strip.uvSize.across, v);
    uv.setXY(row * 2 + 1, (right - origin) / strip.uvSize.across, v);
  }
  position.needsUpdate = true;
  uv.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';

import type { GroundRow } from '../core/groundRows.ts';

type Span = { left: number; right: number };

export type Strip = {
  spans: number;
  span: (row: GroundRow, index: number, out: Span) => void;
  uOrigin: (row: GroundRow) => number;
  lift: number;
  uvSize: { across: number; along: number };
};

const INDICES_PER_QUAD = 6;
const corner = new Vector3();
const bounds = new Box3();
const across: Span = { left: 0, right: 0 };

export function groundStrip(rows: number, strip: Pick<Strip, 'spans'>): BufferGeometry {
  const geometry = new BufferGeometry();
  const perRow = strip.spans * 2;
  const vertices = (rows + 1) * perRow;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices * 3), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(vertices * 3), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(vertices * 2), 2));
  const indices: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let span = 0; span < strip.spans; span++) {
      const left = row * perRow + span * 2;
      const next = left + perRow;
      indices.push(left, next, left + 1, left + 1, next, next + 1);
    }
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
    const origin = strip.uOrigin(ground);
    const v = -z / strip.uvSize.along;
    const up = facing(ground.rise);
    for (let span = 0; span < strip.spans; span++) {
      strip.span(ground, span, across);
      const vertex = (row * strip.spans + span) * 2;
      for (let side = 0; side < 2; side++) {
        const x = side === 0 ? across.left : across.right;
        position.setXYZ(vertex + side, x, y, z);
        normal.setXYZ(vertex + side, 0, up.y, up.z);
        uv.setXY(vertex + side, (x - origin) / strip.uvSize.across, v);
        bounds.expandByPoint(corner.set(x, y, z));
      }
    }
  });
  position.needsUpdate = true;
  normal.needsUpdate = true;
  uv.needsUpdate = true;
  geometry.setDrawRange(0, (rows.length - 1) * strip.spans * INDICES_PER_QUAD);
  geometry.boundingSphere = bounds.getBoundingSphere(geometry.boundingSphere ?? new Sphere());
}

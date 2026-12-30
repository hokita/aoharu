import { describe, expect, it } from 'vitest';

import { rollerHeight } from '../../core/course.ts';
import { groundRow } from '../../core/groundRows.ts';
import { centreX } from '../../core/terrain.ts';
import { groundStrip, layStrip, type Strip } from '../groundStrip.ts';

const HALF = 12;
const piste: Strip = {
  spans: 1,
  span: ({ centre }, _, out) => {
    out.left = centre - HALF;
    out.right = centre + HALF;
  },
  uOrigin: ({ centre }) => centre - HALF,
  lift: 0.005,
  uvSize: { across: HALF * 2, along: 280 },
};
const OUTER = 130;
const HOLE = 11;
const holed: Strip = {
  spans: 2,
  span: ({ centre }, index, out) => {
    out.left = index === 0 ? -OUTER : centre + HOLE;
    out.right = index === 0 ? centre - HOLE : OUTER;
  },
  uOrigin: () => 0,
  lift: 0,
  uvSize: { across: OUTER * 2, along: OUTER * 2 },
};

const everyMetre = (start: number) => Array.from({ length: 281 }, (_, i) => start + i);
const spread = [120, 121, 122, 126, 134, 150, 182, 246, 310, 400];

function laid(rows: number[], strip = piste) {
  const geometry = groundStrip(280, strip);
  layStrip(geometry, strip, rows.map(groundRow));
  return geometry;
}

function vertices(rows: number[]) {
  const geometry = laid(rows);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  return Array.from({ length: rows.length * 2 }, (_, i) => ({
    x: position.getX(i),
    y: position.getY(i),
    z: position.getZ(i),
    u: uv.getX(i),
    v: uv.getY(i),
  }));
}

describe('a ground strip', () => {
  it('lays a row at each given distance, bending with the centre line and rolling with the rollers', () => {
    const points = vertices(spread);
    expect(points.map((p) => p.z)).toEqual(spread.flatMap((z) => [z, z]));
    for (const { x, y, z } of points) {
      expect(Math.abs(x - centreX(z))).toBeCloseTo(HALF);
      expect(y).toBeCloseTo(rollerHeight(z) + 0.005);
    }
    expect(points[0]?.z).toBe(120);
    expect(points.at(-1)?.z).toBe(400);
  });

  it('keeps its texture pinned to the snow as the window moves, and follows the curve across', () => {
    const a = vertices(everyMetre(120));
    const b = vertices(spread.map((z) => z + 80));
    const at = (points: typeof a, z: number) => points.filter((p) => p.z === z);
    for (const [p, q] of at(a, 200).map((p, i) => [p, at(b, 200)[i]] as const)) {
      expect(q?.v).toBeCloseTo(p.v);
      expect(q?.u).toBeCloseTo(p.u);
    }
    expect(at(a, 200).map((p) => p.u)).toEqual([0, 1]);
    expect(at(a, 200)[0]?.v).toBeCloseTo(-200 / 280);
  });

  it('draws only the laid rows', () => {
    expect(laid(spread).drawRange.count).toBe((spread.length - 1) * 6);
    expect(laid(everyMetre(120)).drawRange.count).toBe(280 * 6);
    expect(laid(spread).boundingSphere?.center.z).toBeCloseTo(260, 0);
  });

  it('bounds only the laid rows when a shorter layout replaces a longer one', () => {
    const geometry = laid(everyMetre(120));
    layStrip(geometry, piste, [150, 160, 170].map(groundRow));
    expect(geometry.boundingSphere?.center.z).toBeCloseTo(160, 0);
    expect(geometry.boundingSphere?.radius).toBeLessThan(HALF * 2);
  });

  it('faces up along the rollers, lit the same however far apart its rows are', () => {
    const normals = laid(spread).getAttribute('normal');
    spread.forEach((z, row) => {
      const rise = (rollerHeight(z + 0.01) - rollerHeight(z - 0.01)) / 0.02;
      for (const i of [row * 2, row * 2 + 1]) {
        expect(normals.getY(i)).toBeGreaterThan(0.99);
        expect(normals.getZ(i) / normals.getY(i)).toBeCloseTo(-rise, 3);
        expect(normals.getX(i)).toBe(0);
      }
    });
  });

  it('leaves a hole between its spans, so nothing is drawn under the piste twice', () => {
    const geometry = laid(spread, holed);
    expect(geometry.drawRange.count).toBe((spread.length - 1) * 2 * 6);
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    for (let t = 0; t < geometry.drawRange.count; t += 3) {
      const corners = [0, 1, 2].map((k) => index?.getX(t + k) ?? 0);
      const offsets = corners.map((v) => position.getX(v) - centreX(position.getZ(v)));
      const onLeft = offsets.every((x) => x <= -HOLE + 1e-4);
      const onRight = offsets.every((x) => x >= HOLE - 1e-4);
      expect(onLeft || onRight).toBe(true);
    }
    expect(position.getX(0)).toBe(-OUTER);
    expect(position.getX(3)).toBe(OUTER);
  });
});

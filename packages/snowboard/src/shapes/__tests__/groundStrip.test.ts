import { describe, expect, it } from 'vitest';

import { rollerHeight } from '../../core/course.ts';
import { centreX } from '../../core/terrain.ts';
import { groundStrip, layStrip, type Strip } from '../groundStrip.ts';

const HALF = 12;
const piste: Strip = {
  edges: (z) => ({ left: centreX(z) - HALF, right: centreX(z) + HALF }),
  uOrigin: (z) => centreX(z) - HALF,
  lift: 0.005,
  uvSize: { across: HALF * 2, along: 280 },
};

function vertices(start: number) {
  const geometry = groundStrip(280);
  layStrip(geometry, piste, start, 280);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  return Array.from({ length: position.count }, (_, i) => ({
    x: position.getX(i),
    y: position.getY(i),
    z: position.getZ(i),
    u: uv.getX(i),
    v: uv.getY(i),
  }));
}

describe('a ground strip', () => {
  it('runs one metre a row along the piste, bending with the centre line and rolling with the rollers', () => {
    const points = vertices(120);
    expect(points).toHaveLength(281 * 2);
    for (const { x, y, z } of points) {
      expect(Math.abs(x - centreX(z))).toBeCloseTo(HALF);
      expect(y).toBeCloseTo(rollerHeight(z) + 0.005);
    }
    expect(points[0]?.z).toBe(120);
    expect(points.at(-1)?.z).toBe(400);
  });

  it('keeps its texture pinned to the snow as the window moves, and follows the curve across', () => {
    const a = vertices(120);
    const b = vertices(160);
    const at = (points: typeof a, z: number) => points.filter((p) => p.z === z);
    for (const [p, q] of at(a, 200).map((p, i) => [p, at(b, 200)[i]] as const)) {
      expect(q?.v).toBeCloseTo(p.v);
      expect(q?.u).toBeCloseTo(p.u);
    }
    expect(at(a, 200).map((p) => p.u)).toEqual([0, 1]);
    expect(at(a, 200)[0]?.v).toBeCloseTo(-200 / 280);
  });

  it('faces up, so the snow is lit and seen from above', () => {
    const geometry = groundStrip(280);
    layStrip(geometry, piste, 120, 280);
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) expect(normal.getY(i)).toBeGreaterThan(0.99);
    expect(geometry.index?.count).toBe(280 * 6);
    expect(geometry.boundingSphere?.center.z).toBeCloseTo(260, 0);
  });
});

import { describe, expect, it } from 'vitest';

import { KICKER, KICKER_HALF_FOOTPRINT, kickerSurface } from '../../core/kickerShape.ts';
import { kickerGeometry } from '../kicker.ts';

const geometry = kickerGeometry();
const position = geometry.getAttribute('position');
const points = Array.from({ length: position.count }, (_, i) => ({
  x: position.getX(i),
  y: position.getY(i),
  z: position.getZ(i),
}));

describe('kickerGeometry', () => {
  it('puts every surface vertex on the kicker surface the game uses for ground height', () => {
    for (const { x, y, z } of points) {
      if (z >= KICKER.length - 1e-6) continue;
      expect(y).toBeCloseTo(kickerSurface(x, z), 4);
    }
  });

  it('gives the game the height of the mesh between vertices too, within 5 mm', () => {
    const ids = Array.from(geometry.getIndex()?.array ?? []);
    let checked = 0;
    for (let i = 0; i < ids.length; i += 3) {
      const corners = [ids[i], ids[i + 1], ids[i + 2]].map((k) => points[k ?? 0]);
      if (corners.some((p) => !p || p.z >= KICKER.length - 1e-6)) continue;
      const [a, b, c] = corners.map((p) => p ?? { x: 0, y: 0, z: 0 });
      if (!a || !b || !c) continue;
      for (const [wa, wb, wc] of [
        [1 / 3, 1 / 3, 1 / 3],
        [0.5, 0.5, 0],
        [0, 0.5, 0.5],
      ] as const) {
        const x = wa * a.x + wb * b.x + wc * c.x;
        const y = wa * a.y + wb * b.y + wc * c.y;
        const z = wa * a.z + wb * b.z + wc * c.z;
        expect(Math.abs(kickerSurface(x, z) - y)).toBeLessThan(0.005);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('spans the footprint from the tail to the lip', () => {
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    expect(Math.min(...xs)).toBeCloseTo(-KICKER_HALF_FOOTPRINT);
    expect(Math.max(...xs)).toBeCloseTo(KICKER_HALF_FOOTPRINT);
    expect(Math.min(...zs)).toBeCloseTo(0);
    expect(Math.max(...zs)).toBeCloseTo(KICKER.length);
    expect(Math.max(...points.map((p) => p.y))).toBeCloseTo(KICKER.height);
  });

  it('closes the lip with a back wall down to the snow', () => {
    const back = points.filter((p) => Math.abs(p.z - KICKER.length) < 1e-6);
    expect(back.some((p) => Math.abs(p.x) < 1e-6 && p.y === 0)).toBe(true);
    expect(back.some((p) => Math.abs(p.x) < 1e-6 && Math.abs(p.y - KICKER.height) < 1e-6)).toBe(
      true,
    );
  });

  it('is indexed triangles only, no degenerate ones', () => {
    const index = geometry.getIndex();
    expect(index).not.toBeNull();
    const ids = Array.from(index?.array ?? []);
    expect(ids.length % 3).toBe(0);
    for (let i = 0; i < ids.length; i += 3) {
      const [a, b, c] = [ids[i], ids[i + 1], ids[i + 2]].map(
        (k) => points[k ?? 0] ?? { x: 0, y: 0, z: 0 },
      );
      if (!a || !b || !c) throw new Error('missing vertex');
      const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
      const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
      const area = Math.hypot(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x);
      expect(area).toBeGreaterThan(1e-6);
    }
  });
});

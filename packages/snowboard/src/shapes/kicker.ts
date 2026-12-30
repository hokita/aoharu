import { BufferGeometry, Float32BufferAttribute } from 'three';

import { type KickerPoint, kickerRows } from '../core/kickerShape.ts';

type Point = KickerPoint;

function grid(rows: Point[][]): { points: Point[]; indices: number[] } {
  const width = rows[0]?.length ?? 0;
  const points = rows.flat();
  const indices: number[] = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < width - 1; c++) {
      const a = r * width + c;
      const b = a + width;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { points, indices };
}

function backWall(lip: Point[], offset: number): { points: Point[]; indices: number[] } {
  const foot = lip.map(([x, , z]): Point => [x, 0, z]);
  const indices: number[] = [];
  for (let c = 0; c < lip.length - 1; c++) {
    const top = offset + c;
    const bottom = offset + lip.length + c;
    if ((lip[c]?.[1] ?? 0) > 0) indices.push(top, top + 1, bottom);
    if ((lip[c + 1]?.[1] ?? 0) > 0) indices.push(top + 1, bottom + 1, bottom);
  }
  return { points: [...lip, ...foot], indices };
}

function withoutDegenerates(points: Point[], indices: number[]): number[] {
  const kept: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]].map(
      (k) => points[k ?? 0] ?? [0, 0, 0],
    );
    if (!a || !b || !c) continue;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [ux = 0, uy = 0, uz = 0] = u;
    const [vx = 0, vy = 0, vz = 0] = v;
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    if (area > 1e-6) kept.push(...[indices[i], indices[i + 1], indices[i + 2]].map((k) => k ?? 0));
  }
  return kept;
}

export function kickerGeometry(): BufferGeometry {
  const rows = kickerRows();
  const surface = grid(rows);
  const wall = backWall(rows.at(-1) ?? [], surface.points.length);
  const points = [...surface.points, ...wall.points];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex(withoutDegenerates(points, [...surface.indices, ...wall.indices]));
  return geometry;
}

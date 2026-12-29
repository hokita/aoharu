import { type BufferGeometry, Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { farTree, NEAR_TREE_TIERS, nearTree, snowyRock } from '../snow3d/propGeometry';

const SNOW_WHITE = new Color(0xffffff);

interface Face {
  top: number;
  bottom: number;
  normalY: number;
  snowy: boolean;
  tint: Color;
}

function faces(geometry: BufferGeometry): Face[] {
  const flat = geometry.index === null ? geometry : geometry.toNonIndexed();
  const position = flat.getAttribute('position');
  const color = flat.getAttribute('color');
  const result: Face[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k));
    const normal = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    const tint = new Color(color.getX(i), color.getY(i), color.getZ(i));
    result.push({
      top: Math.max(a.y, b.y, c.y),
      bottom: Math.min(a.y, b.y, c.y),
      normalY: normal.y,
      snowy: tint.equals(SNOW_WHITE),
      tint,
    });
  }
  return result;
}

function topCap(geometry: BufferGeometry): { bottom: number; top: number } {
  const snow = faces(geometry).filter((face) => face.snowy);
  const top = Math.max(...snow.map((face) => face.top));
  const cap = snow.filter((face) => face.top === top);
  return { bottom: Math.min(...cap.map((face) => face.bottom)), top };
}

describe('nearTree', () => {
  it('stays within 38 triangles', () => {
    expect(faces(nearTree()).length).toBeLessThanOrEqual(38);
  });

  it('keeps every bit of snow outside the tiers, where the camera can see it', () => {
    const position = nearTree().getAttribute('position');
    const color = nearTree().getAttribute('color');
    for (let i = 0; i < position.count; i++) {
      if (!new Color(color.getX(i), color.getY(i), color.getZ(i)).equals(SNOW_WHITE)) continue;
      const point = new Vector3().fromBufferAttribute(position, i);
      const reach = Math.hypot(point.x, point.z);
      for (const { radius, height, base } of NEAR_TREE_TIERS) {
        const along = (point.y - base) / height;
        if (along <= 0 || along >= 1) continue;
        expect(reach).toBeGreaterThanOrEqual(radius * (1 - along) - 1e-6);
      }
    }
  });

  it('wears its snow cap on the top tier', () => {
    expect(topCap(nearTree()).bottom).toBeGreaterThan(NEAR_TREE_TIERS[2].base);
  });
});

describe('farTree', () => {
  it('wears the same snow cap as the near tree, so nothing pops at the switch', () => {
    const far = topCap(farTree());
    const near = topCap(nearTree());
    expect(far.top).toBeCloseTo(near.top, 6);
    expect(far.bottom).toBeCloseTo(near.bottom, 6);
    const apex = (geometry: BufferGeometry) => Math.max(...faces(geometry).map((face) => face.top));
    expect(apex(farTree())).toBeCloseTo(apex(nearTree()), 6);
  });

  it('stays within 20 triangles and keeps a snow cap', () => {
    const all = faces(farTree());
    expect(all.length).toBeLessThanOrEqual(20);
    expect(all.some((face) => face.snowy)).toBe(true);
  });
});

describe('snowyRock', () => {
  it('stays within 36 triangles', () => {
    expect(faces(snowyRock()).length).toBeLessThanOrEqual(36);
  });

  it('is the same lumpy shape every time it is built', () => {
    const first = Array.from(snowyRock().getAttribute('position').array);
    expect(Array.from(snowyRock().getAttribute('position').array)).toEqual(first);
    const radii = new Set(
      first
        .reduce<number[][]>((points, value, i) => {
          if (i % 3 === 0) points.push([]);
          points[points.length - 1].push(value);
          return points;
        }, [])
        .map(([x, y, z]) => Math.hypot(x, y, z).toFixed(2)),
    );
    expect(radii.size).toBeGreaterThan(3);
  });

  it('carries snow only on its top face, ringed by rock', () => {
    const all = faces(snowyRock());
    const lightest = Math.max(...all.map((face) => face.tint.getHSL({ h: 0, s: 0, l: 0 }).l));
    const isSnow = (face: Face) => face.tint.getHSL({ h: 0, s: 0, l: 0 }).l === lightest;
    expect(all.filter(isSnow).length).toBeGreaterThan(0);
    for (const face of all) expect(isSnow(face)).toBe(face.normalY > 0.8);
  });

  it('paints its snow a blue-grey the white snow ground never shows', () => {
    const all = faces(snowyRock());
    const top = all.reduce((best, face) => (face.normalY > best.normalY ? face : best));
    const lightness = top.tint.getHSL({ h: 0, s: 0, l: 0 }).l;
    expect(top.tint.equals(SNOW_WHITE)).toBe(false);
    expect(lightness).toBeLessThan(0.93);
    expect(lightness).toBeGreaterThan(0.75);
    expect(top.tint.b).toBeGreaterThan(top.tint.r);
  });
});

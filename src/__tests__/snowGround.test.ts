import {
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  Raycaster,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';

import { HALF_WIDTH } from '../core/snow/tuning';
import { wallTrees } from '../snow3d/slopeLayout';
import { createForest } from '../snow3d/slopeProps';
import {
  bankHeight,
  createSnowGround,
  groundOffset,
  SNOW_TEXTURE_SIZE,
  snowPixels,
} from '../snow3d/snowGround';

describe('bankHeight', () => {
  it('stays flat across the whole course', () => {
    for (const x of [0, 2, -4, HALF_WIDTH, -HALF_WIDTH - 0.1]) expect(bankHeight(x)).toBe(0);
  });

  it('rises to a 0.6 m bank just past each edge and never dips below the snow', () => {
    expect(bankHeight(HALF_WIDTH + 1)).toBeCloseTo(0.6);
    expect(bankHeight(-HALF_WIDTH - 1)).toBeCloseTo(0.6);
    for (let x = 0; x < 30; x += 0.25) {
      expect(bankHeight(x)).toBeGreaterThanOrEqual(0);
      expect(bankHeight(x)).toBeLessThanOrEqual(0.6 + 1e-9);
    }
  });
});

function pixel(pixels: Uint8Array, column: number, row: number): number[] {
  const at = (row * SNOW_TEXTURE_SIZE + column) * 4;
  return Array.from(pixels.slice(at, at + 3));
}

function columnStep(pixels: Uint8Array, left: number, right: number): number {
  let sum = 0;
  for (let row = 0; row < SNOW_TEXTURE_SIZE; row++) {
    const a = pixel(pixels, left, row);
    const b = pixel(pixels, right, row);
    sum += a.reduce((total, value, k) => total + Math.abs(value - b[k]), 0);
  }
  return sum / SNOW_TEXTURE_SIZE;
}

describe('snowPixels', () => {
  it('draws the same snow every time', () => {
    expect(snowPixels()).toEqual(snowPixels());
  });

  it('is mostly near-white snow', () => {
    const pixels = snowPixels();
    let lightness = 0;
    for (let i = 0; i < pixels.length; i += 4)
      lightness += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 765;
    expect(lightness / (pixels.length / 4)).toBeGreaterThan(0.9);
  });

  it('tiles without a seam where the right edge meets the left', () => {
    const pixels = snowPixels();
    const last = SNOW_TEXTURE_SIZE - 1;
    const middle = SNOW_TEXTURE_SIZE / 2;
    expect(columnStep(pixels, last, 0)).toBeLessThan(columnStep(pixels, middle, middle + 1) * 1.5);
  });
});

describe('groundOffset', () => {
  it('scrolls the same deep in the run as at the start', () => {
    expect(groundOffset(8000.5)).toBeCloseTo(groundOffset(0.5), 6);
    expect(groundOffset(4)).toBeCloseTo(0.5, 6);
  });
});

describe('createSnowGround', () => {
  it('smooths the snow texture up close instead of showing square texels', () => {
    const ground = createSnowGround('stage1');
    const { material } = ground.mesh;
    const map = material instanceof MeshLambertMaterial ? material.map : null;
    expect(map?.magFilter).toBe(LinearFilter);
    expect(map?.minFilter).toBe(LinearMipmapLinearFilter);
    ground.dispose();
  });
});

function snowHeightAt(ground: ReturnType<typeof createSnowGround>, x: number): number {
  ground.mesh.updateMatrixWorld();
  const down = new Raycaster(new Vector3(x, 10, -40), new Vector3(0, -1, 0));
  const [hit] = down.intersectObject(ground.mesh);
  return hit.point.y;
}

describe('the banked snow under the wall trees', () => {
  const ground = createSnowGround('stage1');
  const forest = createForest('stage1');
  const wallRows = [...new Set(wallTrees(0).map((tree) => tree.x))];

  it('meets every wall tree at its trunk base, on both sides', () => {
    expect(wallRows.length).toBeGreaterThanOrEqual(4);
    for (const x of wallRows) expect(snowHeightAt(ground, x)).toBeCloseTo(forest.groundAt(x), 2);
  });

  it('draws the full 0.6 m bank and stays flat where the course is', () => {
    expect(snowHeightAt(ground, HALF_WIDTH + 1)).toBeCloseTo(0.6, 2);
    expect(snowHeightAt(ground, -HALF_WIDTH - 1)).toBeCloseTo(0.6, 2);
    expect(snowHeightAt(ground, HALF_WIDTH + 0.1)).toBe(0);
  });
});

import {
  Color,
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

  it('rises to a 0.8 m bank just past each edge and never dips below the snow', () => {
    expect(bankHeight(HALF_WIDTH + 0.75)).toBeCloseTo(0.8);
    expect(bankHeight(-HALF_WIDTH - 0.75)).toBeCloseTo(0.8);
    for (let x = 0; x < 30; x += 0.25) {
      expect(bankHeight(x)).toBeGreaterThanOrEqual(0);
      expect(bankHeight(x)).toBeLessThanOrEqual(0.8 + 1e-9);
    }
  });

  it('faces the course with a steep wall, not a gentle ramp', () => {
    expect(bankHeight(HALF_WIDTH + 0.75) - bankHeight(HALF_WIDTH + 0.15)).toBeGreaterThanOrEqual(
      0.75,
    );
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

  it('draws the full 0.8 m bank and stays flat where the course is', () => {
    expect(snowHeightAt(ground, HALF_WIDTH + 0.75)).toBeCloseTo(0.8, 2);
    expect(snowHeightAt(ground, -HALF_WIDTH - 0.75)).toBeCloseTo(0.8, 2);
    expect(snowHeightAt(ground, HALF_WIDTH + 0.1)).toBe(0);
  });
});

describe('the snow ground without ?debug=true', () => {
  it('is main’s flat untextured plane', () => {
    const ground = createSnowGround('current');
    const { material } = ground.mesh;
    expect(material instanceof MeshLambertMaterial ? material.map : 'not lambert').toBeNull();
    const position = ground.mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) expect(position.getY(i)).toBeCloseTo(0, 9);
  });
});

describe('the snow texture while riding', () => {
  function textureAt(ground: ReturnType<typeof createSnowGround>, worldZ: number): number {
    ground.mesh.updateMatrixWorld();
    const [hit] = new Raycaster(new Vector3(2, 10, worldZ), new Vector3(0, -1, 0)).intersectObject(
      ground.mesh,
    );
    const { material } = ground.mesh;
    const map = material instanceof MeshLambertMaterial ? material.map : null;
    if (hit?.uv === undefined || map === null) throw new Error('no textured snow under the point');
    const v = hit.uv.y * map.repeat.y + map.offset.y;
    return v - Math.floor(v);
  }

  it('stays fixed to the slope as the rider moves down it', () => {
    const ground = createSnowGround('stage1');
    ground.follow(860);
    const before = textureAt(ground, -900);
    for (const z of [861.3, 865.7, 890]) {
      ground.follow(z);
      const drift = Math.abs(textureAt(ground, -900) - before);
      expect(Math.min(drift, 1 - drift)).toBeLessThan(1e-3);
    }
  });
});

function rowStep(pixels: Uint8Array, top: number, bottom: number): number {
  let sum = 0;
  for (let column = 0; column < SNOW_TEXTURE_SIZE; column++) {
    const a = pixel(pixels, column, top);
    const b = pixel(pixels, column, bottom);
    sum += a.reduce((total, value, k) => total + Math.abs(value - b[k]), 0);
  }
  return sum / SNOW_TEXTURE_SIZE;
}

describe('snowPixels along the slope', () => {
  it('tiles without a seam where the last row meets the first', () => {
    const pixels = snowPixels();
    const last = SNOW_TEXTURE_SIZE - 1;
    const middle = SNOW_TEXTURE_SIZE / 2;
    expect(rowStep(pixels, last, 0)).toBeLessThan(rowStep(pixels, middle, middle + 1) * 1.5);
  });
});

describe('the bank face', () => {
  const ground = createSnowGround('stage1');

  function tintAt(x: number): Color {
    ground.mesh.updateMatrixWorld();
    const [hit] = new Raycaster(new Vector3(x, 10, -40), new Vector3(0, -1, 0)).intersectObject(
      ground.mesh,
    );
    const color = ground.mesh.geometry.getAttribute('color');
    if (hit?.face === undefined || hit.face === null) throw new Error('no snow under the point');
    const corners = [hit.face.a, hit.face.b, hit.face.c];
    const weights = hit.barycoord?.toArray() ?? [1 / 3, 1 / 3, 1 / 3];
    const tint = new Color(0, 0, 0);
    corners.forEach((corner, k) => {
      tint.r += color.getX(corner) * weights[k];
      tint.g += color.getY(corner) * weights[k];
      tint.b += color.getZ(corner) * weights[k];
    });
    return tint;
  }

  it('is shaded snow-blue, so the course edge reads from the chase camera', () => {
    for (const side of [-1, 1]) {
      const face = tintAt(side * (HALF_WIDTH + 0.45));
      expect(face.r).toBeLessThan(0.85);
      expect(face.b).toBeGreaterThan(face.r);
    }
  });

  it('leaves the course and the flat bank top white', () => {
    for (const x of [0, HALF_WIDTH - 0.5, -HALF_WIDTH + 0.5, HALF_WIDTH + 4, -HALF_WIDTH - 4]) {
      expect(tintAt(x).getHex()).toBe(0xffffff);
    }
  });

  it('shows the shade through the material', () => {
    const { material } = ground.mesh;
    expect(material instanceof MeshLambertMaterial && material.vertexColors).toBe(true);
  });
});

import { Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Obstacle } from '../core/snow/course';
import { chunkAt, chunkIndexAt } from '../core/snow/course';
import { initialRide } from '../core/snow/ride';
import { HALF_WIDTH } from '../core/snow/tuning';
import { chaseCamera, wallTrees } from '../snow3d/slopeLayout';
import { createForest, NEAR_TREES_M, placeForest } from '../snow3d/slopeProps';
import { bankHeight } from '../snow3d/snowGround';

function obstaclesAt(z: number) {
  const index = chunkIndexAt(z);
  return [...chunkAt(1, index), ...chunkAt(1, index + 1), ...wallTrees(z)];
}

function frustumAt(z: number): Frustum {
  const camera = new PerspectiveCamera(55, 420 / 912, 0.1, 130);
  const view = chaseCamera({ ...initialRide(1), z });
  camera.position.set(...view.position);
  camera.lookAt(...view.target);
  camera.updateMatrixWorld();
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
}

const meshes = (forest: ReturnType<typeof createForest>) => [
  forest.nearTrees,
  forest.farTrees,
  forest.rocks,
];

const tree = (z: number): Obstacle => ({ kind: 'tree', x: 0, z, r: 0.6 });

describe('placeForest', () => {
  it('keeps the forest drawn after the rider travels past the first window', () => {
    const forest = createForest('stage1');
    placeForest(forest, obstaclesAt(0), 0);
    for (const mesh of meshes(forest)) frustumAt(0).intersectsObject(mesh);
    placeForest(forest, obstaclesAt(1000), 1000);
    for (const mesh of meshes(forest)) {
      expect(!mesh.frustumCulled || frustumAt(1000).intersectsObject(mesh)).toBe(true);
    }
  });

  it('draws trees close to the rider in full and the rest as distant trees', () => {
    const forest = createForest('stage1');
    const riderZ = 500;
    placeForest(
      forest,
      [tree(490), tree(riderZ + NEAR_TREES_M - 1), tree(riderZ + NEAR_TREES_M), tree(600)],
      riderZ,
    );
    expect(forest.nearTrees.count).toBe(2);
    expect(forest.farTrees.count).toBe(2);
  });

  it('keeps every tree in one mesh in the current look', () => {
    const forest = createForest('current');
    placeForest(forest, [tree(490), tree(600)], 500);
    expect(forest.nearTrees.count).toBe(2);
    expect(forest.farTrees.count).toBe(0);
  });
});

describe('placeForest on the banks', () => {
  it('stands stage 1 wall trees on the snow bank and keeps the current look on flat snow', () => {
    const wallX = HALF_WIDTH + 0.9;
    const heightOf = (look: 'current' | 'stage1') => {
      const forest = createForest(look);
      placeForest(forest, [{ kind: 'tree', x: wallX, z: 10, r: 0.6 }], 0);
      const matrix = new Matrix4();
      forest.nearTrees.getMatrixAt(0, matrix);
      return new Vector3().setFromMatrixPosition(matrix).y;
    };
    expect(heightOf('stage1')).toBeCloseTo(bankHeight(wallX));
    expect(bankHeight(wallX)).toBeGreaterThan(0.3);
    expect(heightOf('current')).toBe(0);
  });
});

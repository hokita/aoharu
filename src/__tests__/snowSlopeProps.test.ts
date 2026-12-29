import { Frustum, Matrix4, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';

import { chunkAt, chunkIndexAt } from '../core/snow/course';
import { initialRide } from '../core/snow/ride';
import { chaseCamera, wallTrees } from '../snow3d/slopeLayout';
import { createForest, placeForest } from '../snow3d/slopeProps';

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

describe('placeForest', () => {
  it('keeps the forest drawn after the rider travels past the first window', () => {
    const forest = createForest();
    placeForest(forest, obstaclesAt(0));
    for (const mesh of Object.values(forest)) frustumAt(0).intersectsObject(mesh);
    placeForest(forest, obstaclesAt(1000));
    for (const mesh of Object.values(forest)) {
      expect(!mesh.frustumCulled || frustumAt(1000).intersectsObject(mesh)).toBe(true);
    }
  });
});

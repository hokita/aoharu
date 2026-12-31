import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PerspectiveCamera,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
} from 'three';
import { describe, expect, it } from 'vitest';

import { keepRiderDrawn } from '../riderCulling.ts';

const STRIP = [-0.1, 0, 0, 0.1, 0, 0, -0.1, 0.2, 0, 0.1, 0.2, 0, -0.1, 0.4, 0, 0.1, 0.4, 0];
const POSED_AWAY = 3;

function skinnedStrip(): { root: Group; mesh: SkinnedMesh; limb: Bone } {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(STRIP, 3));
  geometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  const count = STRIP.length / 3;
  geometry.setAttribute(
    'skinIndex',
    new Uint16BufferAttribute(new Array(count).fill([1, 0, 0, 0]).flat(), 4),
  );
  geometry.setAttribute(
    'skinWeight',
    new Float32BufferAttribute(new Array(count).fill([1, 0, 0, 0]).flat(), 4),
  );
  const hips = new Bone();
  const limb = new Bone();
  hips.add(limb);
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial());
  const root = new Group();
  root.add(hips, mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new Skeleton([hips, limb]));
  return { root, mesh, limb };
}

function cameraOn(x: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(x, 0.2, 1.5);
  camera.lookAt(x, 0.2, 0);
  camera.updateMatrixWorld(true);
  return camera;
}

function drawnBy(camera: PerspectiveCamera, object: Object3D): boolean {
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  return !object.frustumCulled || object.intersectsFrustum(frustum);
}

function firstFramePosedAway(): { root: Group; mesh: SkinnedMesh } {
  const { root, mesh, limb } = skinnedStrip();
  drawnBy(cameraOn(0), mesh);
  limb.position.x = POSED_AWAY;
  root.updateMatrixWorld(true);
  return { root, mesh };
}

describe('keepRiderDrawn', () => {
  it('three culls a skinned mesh by the bounds of the pose it first drew', () => {
    const { mesh } = firstFramePosedAway();
    expect(drawnBy(cameraOn(POSED_AWAY), mesh)).toBe(false);
  });

  it('keeps her drawn when a pose carries her outside the bounds of her first frame', () => {
    const { root, mesh } = firstFramePosedAway();
    keepRiderDrawn(root);
    expect(drawnBy(cameraOn(POSED_AWAY), mesh)).toBe(true);
  });

  it('leaves the board and other rigid meshes culled by their own bounds', () => {
    const { root } = skinnedStrip();
    const board = new Mesh(new BufferGeometry(), new MeshBasicMaterial());
    root.add(board);
    keepRiderDrawn(root);
    expect(board.frustumCulled).toBe(true);
  });
});

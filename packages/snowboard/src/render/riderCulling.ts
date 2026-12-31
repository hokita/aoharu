import { type Object3D, SkinnedMesh } from 'three';

export function keepRiderDrawn(root: Object3D): void {
  root.traverse((node) => {
    if (node instanceof SkinnedMesh) node.frustumCulled = false;
  });
}

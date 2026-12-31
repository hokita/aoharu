import { Mesh, MeshStandardMaterial, type Object3D, type Texture } from 'three';

import type { RiderLook } from '../core/benchPlan.ts';

type Original = { castShadow: boolean; normalMap: Texture | null; aoMap: Texture | null };

export type RiderOriginals = Map<Mesh, Original>;

export function applyRiderLook(root: Object3D, look: RiderLook, originals: RiderOriginals): void {
  root.visible = look !== 'hidden';
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    const material = node.material;
    const original = originals.get(node) ?? {
      castShadow: node.castShadow,
      normalMap: material.normalMap,
      aoMap: material.aoMap,
    };
    originals.set(node, original);
    node.castShadow = look === 'noShadow' ? false : original.castShadow;
    const normalMap = look === 'noMaps' ? null : original.normalMap;
    const aoMap = look === 'noMaps' ? null : original.aoMap;
    if (material.normalMap === normalMap && material.aoMap === aoMap) return;
    material.normalMap = normalMap;
    material.aoMap = aoMap;
    material.needsUpdate = true;
  });
}

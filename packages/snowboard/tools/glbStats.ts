import { type Document, ImageUtils, Primitive } from '@gltf-transform/core';

import type { AssetStats } from './assetBudget.ts';

function triangleCount(primitive: Primitive): number {
  if (primitive.getMode() !== Primitive.Mode.TRIANGLES) return 0;
  const indices = primitive.getIndices();
  const vertices = indices ?? primitive.getAttribute('POSITION');
  return Math.floor((vertices?.getCount() ?? 0) / 3);
}

export function documentStats(document: Document, bytes: number): AssetStats {
  const root = document.getRoot();
  const triangles = root
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())
    .reduce((sum, primitive) => sum + triangleCount(primitive), 0);
  const joints = new Set(root.listSkins().flatMap((skin) => skin.listJoints())).size;
  const textures = root.listTextures().map((texture) => {
    const image = texture.getImage();
    const size = image ? ImageUtils.getSize(image, texture.getMimeType()) : null;
    return { name: texture.getName(), width: size?.[0] ?? 0, height: size?.[1] ?? 0 };
  });
  return {
    bytes,
    triangles,
    materials: root.listMaterials().length,
    joints,
    textures,
    animations: root.listAnimations().map((animation) => animation.getName()),
  };
}

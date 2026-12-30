import type { Document } from '@gltf-transform/core';
import { prune, quantize, weld } from '@gltf-transform/functions';

export async function stripClip(document: Document): Promise<void> {
  const root = document.getRoot();
  for (const material of root.listMaterials()) material.dispose();
  for (const texture of root.listTextures()) texture.dispose();
  await document.transform(
    weld(),
    quantize({ pattern: /^(POSITION|NORMAL|TEXCOORD_0)$/ }),
    prune(),
  );
}

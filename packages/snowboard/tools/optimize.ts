import type { Document, Material, Primitive } from '@gltf-transform/core';
import { dedup, joinPrimitives, meshopt, palette, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

import { gltfIO } from './assetFiles.ts';
import { basisuEncoder } from './basisu.ts';
import { compressTextures } from './ktx2.ts';
import { dropRestChannels } from './restChannels.ts';

function mergeByMaterial(document: Document): void {
  for (const mesh of document.getRoot().listMeshes()) {
    const groups = new Map<Material | null, Primitive[]>();
    for (const primitive of mesh.listPrimitives()) {
      const material = primitive.getMaterial();
      groups.set(material, [...(groups.get(material) ?? []), primitive]);
    }
    for (const primitives of groups.values()) {
      if (primitives.length < 2) continue;
      const merged = joinPrimitives(primitives);
      for (const primitive of primitives) {
        mesh.removePrimitive(primitive);
        primitive.dispose();
      }
      mesh.addPrimitive(merged);
    }
  }
}

const [input, output, flag, encoder] = process.argv.slice(2);
if (!input || !output || (flag && (flag !== '--ktx2' || !encoder))) {
  console.error('usage: optimize.ts <raw.glb> <out.glb> [--ktx2 <basisu command>]');
  process.exit(2);
}

const io = await gltfIO();
const document = await io.read(input);
dropRestChannels(document);
await document.transform(dedup(), palette({ min: 2 }));
mergeByMaterial(document);
if (encoder) await compressTextures(document, basisuEncoder(encoder));
await document.transform(weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(output, document);

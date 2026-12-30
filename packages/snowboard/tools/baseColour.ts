import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Document } from '@gltf-transform/core';
import decode, { init } from '@jsquash/webp/decode.js';

import type { DecodedImage } from './paletteCheck.ts';

const require = createRequire(import.meta.url);

export async function baseColourImage(document: Document): Promise<DecodedImage> {
  const textures = document
    .getRoot()
    .listMaterials()
    .flatMap((material) => material.getBaseColorTexture() ?? []);
  const [texture, ...others] = textures;
  const bytes = texture?.getImage();
  if (!texture || others.length > 0 || !bytes)
    throw new Error(`expected one base colour texture, found ${textures.length}`);
  if (texture.getMimeType() !== 'image/webp')
    throw new Error(`base colour texture is ${texture.getMimeType()}, expected image/webp`);
  await init(
    await WebAssembly.compile(
      readFileSync(require.resolve('@jsquash/webp/codec/dec/webp_dec.wasm')),
    ),
  );
  const decoded = await decode(bytes.slice().buffer);
  return { width: decoded.width, height: decoded.height, data: decoded.data };
}

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { compileFunction } from 'node:vm';
import type { Document } from '@gltf-transform/core';

import type { DecodedImage } from './paletteCheck.ts';

const require = createRequire(import.meta.url);
const TRANSCODER = require.resolve('three/examples/jsm/libs/basis/basis_transcoder.js');
const TRANSCODER_WASM = require.resolve('three/examples/jsm/libs/basis/basis_transcoder.wasm');
const RGBA32 = 13;
const KTX2 = 'image/ktx2';

type Ktx2File = {
  isValid(): boolean;
  getWidth(): number;
  getHeight(): number;
  startTranscoding(): boolean;
  getImageTranscodedSizeInBytes(level: number, layer: number, face: number, format: number): number;
  transcodeImage(
    target: Uint8Array,
    level: number,
    layer: number,
    face: number,
    format: number,
    flags: number,
    channel0: number,
    channel1: number,
  ): number;
  close(): void;
  delete(): void;
};

type Basis = { initializeBasis(): void; KTX2File: new (bytes: Uint8Array) => Ktx2File };

function isBasis(value: unknown): value is Basis {
  return (
    typeof value === 'object' &&
    value !== null &&
    'initializeBasis' in value &&
    typeof value.initializeBasis === 'function' &&
    'KTX2File' in value &&
    typeof value.KTX2File === 'function'
  );
}

async function loadBasis(): Promise<Basis> {
  const holder: { exports: unknown } = { exports: {} };
  const run = compileFunction(
    readFileSync(TRANSCODER, 'utf8'),
    ['module', 'exports', 'require', '__dirname'],
    {
      filename: TRANSCODER,
    },
  );
  run(holder, holder.exports, require, dirname(TRANSCODER));
  const factory = holder.exports;
  if (typeof factory !== 'function')
    throw new Error(`${TRANSCODER} did not export the basis factory`);
  const basis: unknown = await factory({ wasmBinary: readFileSync(TRANSCODER_WASM) });
  if (!isBasis(basis)) throw new Error(`${TRANSCODER} did not give a basis transcoder`);
  basis.initializeBasis();
  return basis;
}

function decodeKtx2(basis: Basis, name: string, bytes: Uint8Array): DecodedImage {
  const file = new basis.KTX2File(bytes);
  try {
    if (!file.isValid() || !file.startTranscoding())
      throw new Error(`${name} is not a readable KTX2 image`);
    const data = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, RGBA32));
    if (!file.transcodeImage(data, 0, 0, 0, RGBA32, 0, -1, -1))
      throw new Error(`${name} did not transcode`);
    return {
      width: file.getWidth(),
      height: file.getHeight(),
      data: new Uint8ClampedArray(data.buffer),
    };
  } finally {
    file.close();
    file.delete();
  }
}

export async function baseColourImages(document: Document): Promise<Record<string, DecodedImage>> {
  const basis = await loadBasis();
  const images: Record<string, DecodedImage> = {};
  for (const material of document.getRoot().listMaterials()) {
    const texture = material.getBaseColorTexture();
    const bytes = texture?.getImage();
    if (!texture || !bytes) continue;
    if (texture.getMimeType() !== KTX2)
      throw new Error(
        `${material.getName()} base colour is ${texture.getMimeType()}, expected ${KTX2}`,
      );
    images[material.getName()] = decodeKtx2(basis, material.getName(), bytes);
  }
  return images;
}

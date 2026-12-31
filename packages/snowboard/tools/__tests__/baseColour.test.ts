import { readFileSync } from 'node:fs';
import { Document } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';

import { baseColourImages } from '../baseColour.ts';

const JACKET_KTX2 = readFileSync(new URL('./fixtures/jacket-8px.ktx2', import.meta.url));
const JACKET = [0x71, 0x95, 0xac];
const ETC1S_ERROR = 4;

describe('baseColourImages', () => {
  it('decodes each garment base colour from KTX2, keyed by material', async () => {
    const document = new Document();
    const texture = document
      .createTexture('jacket_base')
      .setMimeType('image/ktx2')
      .setImage(new Uint8Array(JACKET_KTX2));
    document.createMaterial('jacket').setBaseColorTexture(texture);
    const images = await baseColourImages(document);
    const jacket = images.jacket;
    expect(jacket?.width).toBe(8);
    expect(jacket?.height).toBe(8);
    const pixel = Array.from(jacket?.data.slice(0, 3) ?? []);
    const error = Math.max(...pixel.map((channel, i) => Math.abs(channel - (JACKET[i] ?? 0))));
    expect(error).toBeLessThanOrEqual(ETC1S_ERROR);
  });

  it('refuses a base colour that is not KTX2', async () => {
    const document = new Document();
    const texture = document
      .createTexture('jacket_base')
      .setMimeType('image/png')
      .setImage(new Uint8Array([1]));
    document.createMaterial('jacket').setBaseColorTexture(texture);
    await expect(baseColourImages(document)).rejects.toThrow(
      'jacket base colour is image/png, expected image/ktx2',
    );
  });
});

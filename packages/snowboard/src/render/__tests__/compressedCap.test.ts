import { CompressedTexture } from 'three';
import { describe, expect, it } from 'vitest';

import { type CompressedOriginals, capCompressed } from '../compressedCap.ts';

const level = (side: number) => ({ data: new Uint8Array(side * side), width: side, height: side });

function chain(): CompressedTexture {
  return new CompressedTexture([level(2048), level(1024), level(512)], 2048, 2048);
}

const sides = (texture: CompressedTexture) => texture.mipmaps.map((mip) => mip.width);

describe('capCompressed', () => {
  it('drops the mip levels over the cap and sizes the texture to the new top level', () => {
    const texture = chain();
    const version = texture.version;
    capCompressed(texture, 1024, new WeakMap());
    expect(sides(texture)).toEqual([1024, 512]);
    expect(texture.image).toEqual({ width: 1024, height: 1024 });
    expect(texture.version).toBeGreaterThan(version);
  });

  it('gives the full chain back when the cap is lifted', () => {
    const texture = chain();
    const originals: CompressedOriginals = new WeakMap();
    capCompressed(texture, 1024, originals);
    capCompressed(texture, Number.POSITIVE_INFINITY, originals);
    expect(sides(texture)).toEqual([2048, 1024, 512]);
    expect(texture.image).toEqual({ width: 2048, height: 2048 });
  });

  it('leaves a texture that already fits untouched', () => {
    const texture = chain();
    const version = texture.version;
    capCompressed(texture, Number.POSITIVE_INFINITY, new WeakMap());
    expect(texture.version).toBe(version);
  });
});

import { CompressedTexture, Mesh, MeshStandardMaterial, Scene, Texture } from 'three';
import { describe, expect, it } from 'vitest';

import { sceneTextures } from '../sceneTextures.ts';

const ETC2_RGB_BYTES_PER_TEXEL = 0.5;

function sceneWith(map: Texture): Scene {
  const scene = new Scene();
  scene.add(new Mesh(undefined, new MeshStandardMaterial({ map })));
  return scene;
}

describe('sceneTextures', () => {
  it('counts a plain image at four bytes a texel', () => {
    const texture = new Texture({ width: 64, height: 32 });
    expect(sceneTextures(sceneWith(texture))).toEqual([
      { width: 64, height: 32, bytesPerTexel: 4, mipmaps: true },
    ]);
  });

  it('counts a compressed texture from the bytes of its top level, with its mip chain', () => {
    const level = (side: number) => ({
      data: new Uint8Array(side * side * ETC2_RGB_BYTES_PER_TEXEL),
      width: side,
      height: side,
    });
    const texture = new CompressedTexture([level(64), level(32), level(16)], 64, 64);
    expect(sceneTextures(sceneWith(texture))).toEqual([
      { width: 64, height: 64, bytesPerTexel: ETC2_RGB_BYTES_PER_TEXEL, mipmaps: true },
    ]);
  });
});

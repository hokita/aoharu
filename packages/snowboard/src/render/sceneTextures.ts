import {
  Light,
  LightShadow,
  type Material,
  Mesh,
  type Object3D,
  ShaderMaterial,
  Texture,
} from 'three';

import type { TextureSize } from '../core/textureMemory.ts';

const RGBA_BYTES = 4;
const SHADOW_TEXEL_BYTES = 8;

export function imageSize(image: unknown): { width: number; height: number } | null {
  if (typeof image !== 'object' || image === null) return null;
  if (!('width' in image) || !('height' in image)) return null;
  const { width, height } = image;
  return typeof width === 'number' && typeof height === 'number' ? { width, height } : null;
}

function materialTextures(material: Material, found: Set<Texture>): void {
  const values: unknown[] = Object.values(material);
  if (material instanceof ShaderMaterial) {
    for (const uniform of Object.values(material.uniforms)) values.push(uniform.value);
  }
  for (const value of values) if (value instanceof Texture) found.add(value);
}

function shadowSize(object: Object3D): TextureSize | null {
  if (!(object instanceof Light) || !object.castShadow || !('shadow' in object)) return null;
  const map = object.shadow instanceof LightShadow ? object.shadow.map : null;
  if (!map) return null;
  return {
    width: map.width,
    height: map.height,
    bytesPerTexel: SHADOW_TEXEL_BYTES,
    mipmaps: false,
  };
}

export function textureSet(scene: Object3D): Set<Texture> {
  const found = new Set<Texture>();
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials: Material[] = [object.material].flat();
    for (const material of materials) materialTextures(material, found);
  });
  return found;
}

export function sceneTextures(scene: Object3D): TextureSize[] {
  const sizes: TextureSize[] = [];
  scene.traverse((object) => {
    const shadow = shadowSize(object);
    if (shadow) sizes.push(shadow);
  });
  for (const texture of textureSet(scene)) {
    const size = imageSize(texture.image);
    if (!size) continue;
    sizes.push({ ...size, bytesPerTexel: RGBA_BYTES, mipmaps: texture.generateMipmaps });
  }
  return sizes;
}

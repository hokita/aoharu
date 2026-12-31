import type { CompressedTexture } from 'three';

import { firstLevelWithin } from '../core/textureMemory.ts';

type Levels = CompressedTexture['mipmaps'];
export type CompressedOriginals = WeakMap<CompressedTexture, Levels>;

export function capCompressed(
  texture: CompressedTexture,
  cap: number,
  originals: CompressedOriginals,
): void {
  const levels = originals.get(texture) ?? texture.mipmaps;
  const start = firstLevelWithin(levels, cap);
  const top = levels[start];
  if (!top || texture.mipmaps[0] === top) return;
  originals.set(texture, levels);
  texture.dispose();
  texture.mipmaps = levels.slice(start);
  texture.image = { width: top.width, height: top.height };
  texture.needsUpdate = true;
}

import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { CompressedTexture, type Texture } from 'three';

import { cappedSize } from '../core/textureMemory.ts';
import { type CompressedOriginals, capCompressed } from './compressedCap.ts';
import { imageSize, textureSet } from './sceneTextures.ts';

const CHECK_SECONDS = 1;

type Drawable = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

function isDrawable(image: unknown): image is Drawable {
  return (
    image instanceof HTMLImageElement ||
    image instanceof HTMLCanvasElement ||
    (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap)
  );
}

function shrunk(image: Drawable, width: number, height: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

function replaceImage(texture: Texture, image: Drawable): void {
  texture.dispose();
  texture.image = image;
  texture.needsUpdate = true;
}

function fit(texture: Texture, cap: number, originals: WeakMap<Texture, Drawable>): void {
  const original = originals.get(texture) ?? texture.image;
  if (!isDrawable(original)) return;
  const size = imageSize(original);
  const target = size && cappedSize(size, cap);
  if (!target) {
    if (texture.image === original) return;
    originals.delete(texture);
    replaceImage(texture, original);
    return;
  }
  const current = imageSize(texture.image);
  if (current?.width === target.width && current.height === target.height) return;
  const smaller = shrunk(original, target.width, target.height);
  if (!smaller) return;
  originals.set(texture, original);
  replaceImage(texture, smaller);
}

export function TextureCap({ cap }: { cap: number }) {
  const [originals] = useState(() => new WeakMap<Texture, Drawable>());
  const [compressed] = useState<CompressedOriginals>(() => new WeakMap());
  const sinceCheck = useRef(CHECK_SECONDS);
  useFrame(({ scene }, delta) => {
    sinceCheck.current += delta;
    if (sinceCheck.current < CHECK_SECONDS) return;
    sinceCheck.current = 0;
    for (const texture of textureSet(scene)) {
      if (texture instanceof CompressedTexture) capCompressed(texture, cap, compressed);
      else fit(texture, cap, originals);
    }
  });
  return null;
}

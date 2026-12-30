import { CanvasTexture, Color, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';

import { CORDUROY_PITCH, glintAt, grooveShade, ridgeNormal } from '../core/corduroy.ts';
import { PISTE_HALF_WIDTH, SEGMENT_LENGTH } from '../core/course.ts';

const WIDTH = 128;
const HEIGHT = 4;
const GROOVE = new Color('#a8a6da');
const CREST = new Color('#eff2fa');
const GROOVE_SHARPNESS = 0.5;

function stripeTexture(pixel: (u: number) => [number, number, number]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  const image = context.createImageData(WIDTH, HEIGHT);
  for (let x = 0; x < WIDTH; x++) {
    const [r, g, b] = pixel((x + 0.5) / WIDTH);
    for (let y = 0; y < HEIGHT; y++) image.data.set([r, g, b, 255], (y * WIDTH + x) * 4);
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  texture.repeat.set((PISTE_HALF_WIDTH * 2) / CORDUROY_PITCH, 1);
  return texture;
}

const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255);

const mixed = new Color();
const encoded = { r: 0, g: 0, b: 0 };

export function corduroyAlbedo(u: number): [number, number, number] {
  mixed.copy(GROOVE).lerp(CREST, grooveShade(u) ** GROOVE_SHARPNESS);
  mixed.getRGB(encoded, SRGBColorSpace);
  return [byte(encoded.r), byte(encoded.g), byte(encoded.b)];
}

export function corduroyMaps(): { map: CanvasTexture; normalMap: CanvasTexture } {
  const map = stripeTexture(corduroyAlbedo);
  map.colorSpace = SRGBColorSpace;
  const normalMap = stripeTexture((u) => {
    const { across, up } = ridgeNormal(u);
    return [byte(across * 0.5 + 0.5), byte(0.5), byte(up * 0.5 + 0.5)];
  });
  normalMap.colorSpace = NoColorSpace;
  return { map, normalMap };
}

const GLINT_SIZE = 256;
const GLINT_TILES_PER_SEGMENT = 10;
const GLINT_TILE_METERS = SEGMENT_LENGTH / GLINT_TILES_PER_SEGMENT;
const MATTE = 235;
const SHINY = 20;

export function glintRoughness(windowLength: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = GLINT_SIZE;
  canvas.height = GLINT_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  const image = context.createImageData(GLINT_SIZE, GLINT_SIZE);
  for (let y = 0; y < GLINT_SIZE; y++) {
    for (let x = 0; x < GLINT_SIZE; x++) {
      const level = glintAt(x, y) ? SHINY : MATTE;
      image.data.set([level, level, level, 255], (y * GLINT_SIZE + x) * 4);
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set((PISTE_HALF_WIDTH * 2) / GLINT_TILE_METERS, windowLength / GLINT_TILE_METERS);
  return texture;
}

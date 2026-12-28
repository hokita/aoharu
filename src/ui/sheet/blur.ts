import { HEIGHT, WIDTH } from '../../gameConfig';
import type { Rect, SurfacePen } from './shapes';
import { RADIUS } from './surface';

const BLUR_QUALITY = 0;
const BLUR_OFFSET = 2;
const BLUR_STRENGTH = 1;

interface BlurFilters<Mask> {
  addBlur(quality: number, x: number, y: number, strength: number): unknown;
  addMask(mask: Mask): unknown;
}

interface BlurImage<Mask> {
  filters: { internal: BlurFilters<Mask> } | null;
  setOrigin(x: number, y: number): BlurImage<Mask>;
  setDisplaySize(width: number, height: number): BlurImage<Mask>;
  enableFilters(): BlurImage<Mask>;
}

interface BlurScene<Mask extends SurfacePen, Image extends BlurImage<Mask>> {
  textures: { exists(key: string): boolean };
  add: { image(x: number, y: number, key: string): Image };
  make: { graphics(config: object, addToScene: boolean): Mask };
}

export function addBackdropBlur<Mask extends SurfacePen, Image extends BlurImage<Mask>>(
  scene: BlurScene<Mask, Image>,
  { artKey, shapes, webgl }: { artKey: string; shapes: Rect[]; webgl: boolean },
): Image | null {
  if (!webgl || !scene.textures.exists(artKey)) return null;
  const image = scene.add.image(0, 0, artKey);
  image.setOrigin(0, 0).setDisplaySize(WIDTH, HEIGHT);
  const filters = image.enableFilters().filters;
  if (filters === null) return null;
  const mask = scene.make.graphics({}, false);
  mask.fillStyle(0xffffff, 1);
  for (const { x, y, width, height } of shapes) {
    mask.fillRoundedRect(x, y, width, height, { tl: RADIUS, tr: RADIUS, bl: RADIUS, br: RADIUS });
  }
  filters.internal.addBlur(BLUR_QUALITY, BLUR_OFFSET, BLUR_OFFSET, BLUR_STRENGTH);
  filters.internal.addMask(mask);
  return image;
}

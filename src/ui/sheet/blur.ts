import { HEIGHT, WIDTH } from '../../gameConfig';
import type { Rect } from './shapes';

const BLUR_QUALITY = 0;
const BLUR_OFFSET = 2;
const BLUR_STRENGTH = 1;

interface BlurImage {
  width: number;
  height: number;
  filters: {
    internal: { addBlur(quality: number, x: number, y: number, strength: number): unknown };
  } | null;
  setOrigin(x: number, y: number): BlurImage;
  setDisplaySize(width: number, height: number): BlurImage;
  setCrop(x: number, y: number, width: number, height: number): BlurImage;
  enableFilters(): BlurImage;
}

interface BlurScene<Image extends BlurImage> {
  textures: { exists(key: string): boolean };
  add: { image(x: number, y: number, key: string): Image };
}

export function addBackdropBlur<Image extends BlurImage>(
  scene: BlurScene<Image>,
  { artKey, shapes, webgl }: { artKey: string; shapes: Rect[]; webgl: boolean },
): Image[] {
  if (!webgl || !scene.textures.exists(artKey)) return [];
  return shapes.map((rect) => {
    const image = scene.add.image(0, 0, artKey);
    const sx = image.width / WIDTH;
    const sy = image.height / HEIGHT;
    image.setOrigin(0, 0).setDisplaySize(WIDTH, HEIGHT);
    image.setCrop(rect.x * sx, rect.y * sy, rect.width * sx, rect.height * sy);
    image
      .enableFilters()
      .filters?.internal.addBlur(BLUR_QUALITY, BLUR_OFFSET, BLUR_OFFSET, BLUR_STRENGTH);
    return image;
  });
}

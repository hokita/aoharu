import type Phaser from 'phaser';
import { bindTap, setHitLive } from './hit';
import { drawSurface, type Rect } from './shapes';
import type { SurfaceName } from './surface';

const PRESSED_ALPHA = 0.85;

export interface Plate {
  container: Phaser.GameObjects.Container;
  setLive(live: boolean): void;
}

export function buildPlate(
  scene: Phaser.Scene,
  rect: Rect,
  surface: SurfaceName,
  onTap: () => void,
): Plate {
  const shape = scene.add.graphics();
  drawSurface(shape, { ...rect, x: 0, y: 0 }, surface, 'all');
  const hit = scene.add.rectangle(0, 0, rect.width, rect.height, 0x000000, 0).setOrigin(0, 0);
  const container = scene.add.container(rect.x, rect.y, [shape, hit]);
  hit.on('pointerdown', () => container.setAlpha(PRESSED_ALPHA));
  hit.on('pointerout', () => container.setAlpha(1));
  hit.on('pointerup', () => container.setAlpha(1));
  bindTap(hit, onTap);
  setHitLive(hit, true);
  return { container, setLive: (live) => setHitLive(hit, live) };
}

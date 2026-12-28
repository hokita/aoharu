import type Phaser from 'phaser';
import { type SheetFrame, sheetFrame } from './layout';
import { drawSurface } from './shapes';
import type { SurfaceName } from './surface';

export interface Sheet {
  container: Phaser.GameObjects.Container;
  frame: SheetFrame;
  surface: SurfaceName;
}

export function buildSheet(scene: Phaser.Scene, top: number, surface: SurfaceName): Sheet {
  const frame = sheetFrame(top);
  const shape = scene.add.graphics();
  drawSurface(shape, frame.rect, surface, 'top');
  const container = scene.add.container(0, 0, [shape]);
  return { container, frame, surface };
}

import type Phaser from 'phaser';

import { BIRD_HEIGHT, BIRD_WIDTH } from '../core/tuning';

export const BIRD_TEXTURE = 'bird';

/**
 * Draws the 青鳥 bird into a canvas texture, once per game instance.
 * Shared by the game (the player sprite) and the menu (title mascot and
 * card icon) so the bird looks the same everywhere it appears.
 */
export function ensureBirdTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(BIRD_TEXTURE)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  // Body
  g.fillStyle(0x4da6ff);
  g.fillEllipse(BIRD_WIDTH / 2, BIRD_HEIGHT / 2, BIRD_WIDTH, BIRD_HEIGHT);
  // Belly
  g.fillStyle(0xbfe3ff);
  g.fillEllipse(BIRD_WIDTH / 2 - 4, BIRD_HEIGHT / 2 + 7, BIRD_WIDTH * 0.6, BIRD_HEIGHT * 0.45);
  // Wing
  g.fillStyle(0x2f7fd6);
  g.fillEllipse(BIRD_WIDTH / 2 - 8, BIRD_HEIGHT / 2, 18, 12);
  // Eye
  g.fillStyle(0xffffff);
  g.fillCircle(BIRD_WIDTH - 13, 12, 7);
  g.fillStyle(0x1b2440);
  g.fillCircle(BIRD_WIDTH - 11, 12, 3);
  // Beak
  g.fillStyle(0xffb347);
  g.fillTriangle(BIRD_WIDTH - 4, 14, BIRD_WIDTH + 6, 18, BIRD_WIDTH - 4, 22);
  g.generateTexture(BIRD_TEXTURE, BIRD_WIDTH + 8, BIRD_HEIGHT);
  g.destroy();
}

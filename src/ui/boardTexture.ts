import type Phaser from 'phaser';

const BOARD_TEXTURE = 'snow-board-icon';
const BOARD_TILT_DEGREES = -35;
const SIZE = 34;
const BOARD_WIDTH = 12;
const BINDING_WIDTH = 18;
const BINDING_HEIGHT = 4;
const BINDING_YS = [10, 20];

export function addBoardIcon(scene: Phaser.Scene, x: number, y: number, accent: number) {
  if (!scene.textures.exists(BOARD_TEXTURE)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(accent);
    g.fillRoundedRect((SIZE - BOARD_WIDTH) / 2, 0, BOARD_WIDTH, SIZE, BOARD_WIDTH / 2);
    g.fillStyle(0xffffff);
    for (const bindingY of BINDING_YS) {
      g.fillRect((SIZE - BINDING_WIDTH) / 2, bindingY, BINDING_WIDTH, BINDING_HEIGHT);
    }
    g.generateTexture(BOARD_TEXTURE, SIZE, SIZE);
    g.destroy();
  }
  return scene.add.image(x, y, BOARD_TEXTURE).setAngle(BOARD_TILT_DEGREES);
}

import type Phaser from 'phaser';
import { WIDTH } from '../gameConfig';
import { birdHudStyle } from './birdHud';
import { TYPE } from './typeScale';

const HUD_Y = 70;

export function addDistanceHud(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(WIDTH / 2, HUD_Y, '', birdHudStyle(TYPE.display))
    .setOrigin(0.5)
    .setDepth(10)
    .setVisible(false);
}

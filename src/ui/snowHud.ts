import type Phaser from 'phaser';
import { WIDTH } from '../gameConfig';
import { birdHudStyle } from './birdHud';
import { FLOAT_STROKE_CSS } from './lifeChrome';
import { TYPE } from './typeScale';

const HUD_Y = 70;

export function addDistanceHud(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(WIDTH / 2, HUD_Y, '', birdHudStyle(TYPE.display))
    .setOrigin(0.5)
    .setDepth(10)
    .setVisible(false);
}

const DEBUG_Y = HUD_Y + 36;
const DEBUG_PADDING = { x: 8, y: 4 };

export function debugHudStyle() {
  return {
    ...birdHudStyle(TYPE.caption),
    backgroundColor: FLOAT_STROKE_CSS,
    padding: DEBUG_PADDING,
  };
}

export function addDebugHud(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(WIDTH / 2, DEBUG_Y, '', debugHudStyle())
    .setOrigin(0.5)
    .setDepth(10);
}

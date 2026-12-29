import type Phaser from 'phaser';
import { WIDTH } from '../gameConfig';
import { birdHudStyle } from './birdHud';
import { FLOAT_STROKE_CSS } from './lifeChrome';
import { DEBUG_HUD_Y, DISTANCE_HUD_Y, TRICK_HUD_Y } from './snowHudLook';
import { TYPE } from './typeScale';

export function addDistanceHud(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(WIDTH / 2, DISTANCE_HUD_Y, '', birdHudStyle(TYPE.display))
    .setOrigin(0.5)
    .setDepth(10)
    .setVisible(false);
}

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
    .text(WIDTH / 2, DEBUG_HUD_Y, '', debugHudStyle())
    .setOrigin(0.5)
    .setDepth(10);
}

export function addTrickHud(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(WIDTH / 2, TRICK_HUD_Y, '', birdHudStyle(TYPE.title))
    .setOrigin(0.5)
    .setDepth(10)
    .setVisible(false);
}

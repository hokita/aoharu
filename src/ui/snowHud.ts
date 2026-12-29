import type Phaser from 'phaser';
import type { TrickReadout } from '../core/snow/tricks';
import { WIDTH } from '../gameConfig';
import { birdHudStyle } from './birdHud';
import { FLOAT_STROKE_CSS, floatStrokeWidth } from './lifeChrome';
import { DEBUG_HUD_Y, DISTANCE_HUD_Y, TRICK_HUD_Y, trickHudLook } from './snowHudLook';
import { px, TYPE } from './typeScale';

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

export function showTrick(text: Phaser.GameObjects.Text, readout: TrickReadout | null): void {
  text.setVisible(readout !== null);
  if (readout === null) return;
  const look = trickHudLook(readout.tone);
  text
    .setText(readout.text)
    .setFontSize(px(look.size))
    .setStroke(FLOAT_STROKE_CSS, floatStrokeWidth(look.size))
    .setColor(look.color)
    .setAlpha(look.alpha);
}

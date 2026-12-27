import type Phaser from 'phaser';
import { ensureRoundedRect } from '../lifeTextures';
import { DIE_DEPTH } from './die';
import type { FxMark, FxPainter } from './fx';
import { OVERLAY_DEPTH, TEXT_STYLE } from './panelStyle';

const DUST_WIDTH = 64;
const DUST_HEIGHT = 18;
const DUST_STROKE = 3;
const DUST_ALPHA = 0.75;
const GLOW_RADIUS = 30;
const GLOW_STROKE = 4;
const GLOW_STRENGTH = 5;
const GLOW_DEPTH = DIE_DEPTH - 1;
const CHIP_PADDING = 28;
const CHIP_WIDTH_STEP = 8;
const CHIP_HEIGHT = 36;
const CHIP_DEPTH = OVERLAY_DEPTH + 1;

export function phaserFxPainter(scene: Phaser.Scene): FxPainter<FxMark> {
  return {
    shake: (duration, intensity) => scene.cameras.main.shake(duration, intensity),
    dust: (x, y) =>
      scene.add
        .ellipse(x, y, DUST_WIDTH, DUST_HEIGHT)
        .setStrokeStyle(DUST_STROKE, 0xffffff, DUST_ALPHA)
        .setDepth(DIE_DEPTH - 1),
    glow: (x, y, color) => {
      const ring = scene.add
        .circle(x, y, GLOW_RADIUS)
        .setStrokeStyle(GLOW_STROKE, color)
        .setDepth(GLOW_DEPTH);
      ring.enableFilters().filters?.external.addGlow(color, GLOW_STRENGTH, 0);
      return ring;
    },
    chip: (x, y, text, color) => {
      const label = scene.add
        .text(0, 0, text, { ...TEXT_STYLE, fontSize: '17px', color })
        .setOrigin(0.5);
      const width = Math.ceil((label.width + CHIP_PADDING) / CHIP_WIDTH_STEP) * CHIP_WIDTH_STEP;
      const pill = ensureRoundedRect(
        scene,
        `life-fx-chip-${width}`,
        width,
        CHIP_HEIGHT,
        CHIP_HEIGHT / 2,
        {
          fill: 0xffffff,
          shadow: true,
        },
      );
      return scene.add.container(x, y, [scene.add.image(0, 0, pill), label]).setDepth(CHIP_DEPTH);
    },
  };
}

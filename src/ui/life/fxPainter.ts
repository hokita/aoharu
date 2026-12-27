import type Phaser from 'phaser';
import { HEIGHT, WIDTH } from '../../gameConfig';
import { stageSky } from '../lifeBackdrop';
import { ensureRoundedRect } from '../lifeTextures';
import { px, TYPE } from '../typeScale';
import { DIE_DEPTH } from './die';
import type { FxMark, FxPainter } from './fx';
import { OVERLAY_DEPTH, TEXT_STYLE } from './panelStyle';
import { SPLASH_DEPTH } from './splash';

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
const WIPE_DEPTH = SPLASH_DEPTH - 1;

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
    wipe: (stage) => {
      const sky = stageSky(stage);
      const band = scene.add.graphics().setDepth(WIPE_DEPTH);
      band.fillGradientStyle(sky.top, sky.top, sky.bottom, sky.bottom, 1);
      band.fillRect(0, 0, WIDTH, HEIGHT);
      return band;
    },
    chip: (x, y, text, color) => {
      const label = scene.add
        .text(0, 0, text, { ...TEXT_STYLE, fontSize: px(TYPE.body), color })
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

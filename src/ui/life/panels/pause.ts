import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { ACCENT, addPressEffect, DAY_INK, makeButton } from '../../lifeChrome';
import { ensureRoundedRect } from '../../lifeTextures';
import { px, TYPE } from '../../typeScale';
import { buildOverlay, type Hittable, OverlayPanel } from '../overlay';
import { TEXT_STYLE } from '../panelStyle';
import { gatedHittable } from '../resetGate';

const BUTTON_X = 386;
const BUTTON_Y = 58;
const BUTTON_SIZE = 44;
const BAR_WIDTH = 5;
const BAR_HEIGHT = 16;
const BAR_GAP = 7;
const BAR_FILL = DAY_INK;
const BUTTON_DEPTH = 15;
const BAR_DEPTH = 16;

export interface PauseActions {
  open(): void;
  menu(): void;
  reset(): void;
  mayReset(): boolean;
  close(): void;
}

function buildPauseButton(scene: Phaser.Scene, open: () => void): void {
  const key = ensureRoundedRect(
    scene,
    'life-btn-pause',
    BUTTON_SIZE,
    BUTTON_SIZE,
    BUTTON_SIZE / 2,
    {
      fill: 0xffffff,
      stroke: ACCENT,
      shadow: true,
    },
  );
  scene.add
    .image(BUTTON_X, BUTTON_Y, key)
    .setDepth(BUTTON_DEPTH)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', open);
  for (const side of [-1, 1]) {
    scene.add
      .rectangle(BUTTON_X + (side * BAR_GAP) / 2, BUTTON_Y, BAR_WIDTH, BAR_HEIGHT, BAR_FILL)
      .setDepth(BAR_DEPTH);
  }
}

export class PausePanel {
  readonly panel: OverlayPanel;
  readonly resetButton: Hittable;

  constructor(scene: Phaser.Scene, actions: PauseActions) {
    const title = scene.add
      .text(0, -110, 'きゅうけい', { ...TEXT_STYLE, fontSize: px(TYPE.title) })
      .setOrigin(0.5);
    const menu = makeButton(scene, 0, -30, 220, 56, 'メニューへ', 'ghost', TYPE.label);
    menu.image.on('pointerdown', actions.menu);
    addPressEffect(scene, menu);
    const reset = makeButton(scene, 0, 40, 220, 56, 'リセット', 'ghost', TYPE.label);
    reset.image.on('pointerdown', actions.reset);
    addPressEffect(scene, reset);
    const close = makeButton(scene, 0, 110, 220, 52, 'とじる', 'primary', TYPE.label);
    close.image.on('pointerdown', actions.close);
    addPressEffect(scene, close);

    const parts = buildOverlay(
      scene,
      { key: 'life-panel-pause', width: WIDTH - 100, height: 320 },
      [title, menu.image, menu.label, reset.image, reset.label, close.image, close.label],
    );
    this.resetButton = gatedHittable(reset.image, actions.mayReset);
    buildPauseButton(scene, () => {
      const shown = actions.mayReset();
      reset.image.setVisible(shown);
      reset.label.setVisible(shown);
      actions.open();
    });
    this.panel = new OverlayPanel(scene, parts, [menu.image, close.image], {
      dimCatchesTaps: true,
    });
  }
}

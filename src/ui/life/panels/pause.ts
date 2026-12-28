import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { addPressEffect, makeButton } from '../../lifeChrome';
import { chipLook } from '../../sheet/buttonChip';
import { sheetText } from '../../sheet/text';
import { px, TYPE } from '../../typeScale';
import { PAUSE_BUTTON_HEIGHT, PAUSE_BUTTON_WIDTH, PAUSE_BUTTON_X, PAUSE_BUTTON_Y } from '../layout';
import { buildOverlay, type Hittable, OverlayPanel } from '../overlay';
import { TEXT_STYLE } from '../panelStyle';
import { gatedHittable } from '../resetGate';

const BUTTON_DEPTH = 15;
const PAUSE_LABEL = 'ポーズ';

export interface PauseActions {
  open(): void;
  menu(): void;
  reset(): void;
  mayReset(): boolean;
  close(): void;
}

function buildPauseButton(scene: Phaser.Scene, open: () => void): void {
  const spec = {
    kind: 'secondary' as const,
    surface: 'paper' as const,
    width: PAUSE_BUTTON_WIDTH,
    height: PAUSE_BUTTON_HEIGHT,
  };
  const look = chipLook(scene, spec, true);
  scene.add
    .image(PAUSE_BUTTON_X, PAUSE_BUTTON_Y, look.texture)
    .setDepth(BUTTON_DEPTH)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', open);
  sheetText(scene, PAUSE_BUTTON_X, PAUSE_BUTTON_Y, PAUSE_LABEL, TYPE.body, look.ink)
    .setOrigin(0.5)
    .setDepth(BUTTON_DEPTH);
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
    this.resetButton = gatedHittable(reset.image, reset.label, actions.mayReset);
    buildPauseButton(scene, actions.open);
    this.panel = new OverlayPanel(scene, parts, [menu.image, close.image], {
      dimCatchesTaps: true,
    });
  }
}

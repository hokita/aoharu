import type Phaser from 'phaser';

import { HEIGHT, WIDTH } from '../../gameConfig';
import {
  ACCENT,
  DIM_ALPHA,
  fadeIn,
  type OverlayTweens,
  popIn,
  restOverlay,
  type Scalable,
} from '../lifeChrome';
import { ensureRoundedRect } from '../lifeTextures';
import { buildSheet, type Sheet } from '../sheet/sheet';
import { DIM_COLOR, OVERLAY_DEPTH, PANEL_ALPHA, PANEL_FILL } from './panelStyle';

export interface Hittable {
  setInteractive(config?: { useHandCursor: boolean }): unknown;
  disableInteractive(): unknown;
}

export interface OverlayParts {
  ui: { readonly visible: boolean; setVisible(visible: boolean): unknown };
  dim: Hittable & { setAlpha(alpha: number): unknown };
  inner: Scalable;
}

export class OverlayPanel {
  constructor(
    private readonly scene: { tweens: OverlayTweens },
    private readonly parts: OverlayParts,
    private readonly buttons: Hittable[],
    private readonly options: { dimCatchesTaps: boolean; entrance?: 'pop' | 'fade' } = {
      dimCatchesTaps: false,
    },
  ) {}

  get visible(): boolean {
    return this.parts.ui.visible;
  }

  setActive(active: boolean): void {
    const { ui, dim, inner } = this.parts;
    if (active && !ui.visible) {
      if (this.options.entrance === 'fade') fadeIn(this.scene, dim, inner);
      else popIn(this.scene, dim, inner);
    }
    if (!active) restOverlay(this.scene, dim, inner);
    ui.setVisible(active);
    if (this.options.dimCatchesTaps) {
      if (active) dim.setInteractive();
      else dim.disableInteractive();
    }
    for (const button of this.buttons) {
      if (active) button.setInteractive({ useHandCursor: true });
      else button.disableInteractive();
    }
  }
}

export function liveHittable(control: { setLive(live: boolean): void }): Hittable {
  return {
    setInteractive: () => control.setLive(true),
    disableInteractive: () => control.setLive(false),
  };
}

export function buildSheetOverlay(
  scene: Phaser.Scene,
  top: number,
): {
  ui: Phaser.GameObjects.Container;
  dim: Phaser.GameObjects.Rectangle;
  inner: Phaser.GameObjects.Container;
  sheet: Sheet;
} {
  const dim = scene.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
  const sheet = buildSheet(scene, top, 'paper');
  const ui = scene.add.container(0, 0, [dim, sheet.container]).setDepth(OVERLAY_DEPTH);
  ui.setVisible(false);
  return { ui, dim, inner: sheet.container, sheet };
}

export interface OverlayFrame {
  key: string;
  width: number;
  height: number;
}

export function buildOverlay(
  scene: Phaser.Scene,
  { key, width, height }: OverlayFrame,
  children: Phaser.GameObjects.GameObject[],
): {
  ui: Phaser.GameObjects.Container;
  dim: Phaser.GameObjects.Rectangle;
  inner: Phaser.GameObjects.Container;
  panel: Phaser.GameObjects.Image;
} {
  const cx = WIDTH / 2;
  const cy = HEIGHT / 2;
  const dim = scene.add.rectangle(cx, cy, WIDTH, HEIGHT, DIM_COLOR, DIM_ALPHA);
  const panel = scene.add
    .image(
      0,
      0,
      ensureRoundedRect(scene, key, width, height, 20, {
        fill: PANEL_FILL,
        stroke: ACCENT,
      }),
    )
    .setAlpha(PANEL_ALPHA);
  const inner = scene.add.container(cx, cy, [panel, ...children]);
  const ui = scene.add.container(0, 0, [dim, inner]).setDepth(OVERLAY_DEPTH).setVisible(false);
  return { ui, dim, inner, panel };
}

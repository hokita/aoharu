import { EXAM_THROW_LABEL, EXAM_TITLE } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { type Repaintable, repaintText } from '../../fontReady';
import { addPressEffect, makeButton } from '../../lifeChrome';
import { px, TYPE } from '../../typeScale';
import { buildOverlay, type Hittable, OverlayPanel } from '../overlay';
import { ACCENT_TEXT_CSS, TEXT_STYLE } from '../panelStyle';

export class ExamPanel {
  constructor(
    readonly panel: OverlayPanel,
    private readonly bar: Repaintable,
    private readonly button: Hittable,
  ) {}

  render(barText: string): void {
    repaintText(this.bar, barText);
    this.button.setInteractive({ useHandCursor: true });
  }

  setActive(active: boolean): void {
    this.panel.setActive(active);
  }

  disarm(): void {
    this.button.disableInteractive();
  }
}

export function buildExamPanel(scene: Phaser.Scene, onThrow: () => void): ExamPanel {
  const title = scene.add
    .text(0, -75, EXAM_TITLE, { ...TEXT_STYLE, fontSize: px(TYPE.title) })
    .setOrigin(0.5);
  const bar = scene.add
    .text(0, -20, '', { ...TEXT_STYLE, fontSize: px(TYPE.label), color: ACCENT_TEXT_CSS })
    .setOrigin(0.5);
  const button = makeButton(scene, 0, 55, 240, 56, EXAM_THROW_LABEL, 'primary', TYPE.label);
  button.image.on('pointerdown', onThrow);
  addPressEffect(scene, button);
  const parts = buildOverlay(scene, { key: 'life-panel-exam', width: WIDTH - 80, height: 240 }, [
    title,
    bar,
    button.image,
    button.label,
  ]);
  return new ExamPanel(new OverlayPanel(scene, parts, [button.image]), bar, button.image);
}

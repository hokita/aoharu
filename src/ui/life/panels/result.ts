import type Phaser from 'phaser';

import { SEAT_COUNT } from '../../../core/life/room';
import { WIDTH } from '../../../gameConfig';
import { repaintText } from '../../fontReady';
import { addPressEffect, fitFontSize, makeButton } from '../../lifeChrome';
import { resultRowText } from '../../lifeResult';
import { MEDAL_ICON } from '../../lifeTheme';
import { PLAYER_TEXT_CSS } from '../../playerColors';
import type { FxTime, FxTweens } from '../fxScene';
import { buildOverlay, OverlayPanel } from '../overlay';
import { ACCENT_TEXT_CSS, DIM, TEXT_STYLE } from '../panelStyle';
import { type Celebration, confettiEmitter, createCelebration } from '../particles';
import { type CeremonySkip, ResultCeremony } from './ceremony';
import type { ResultLine } from './resultView';

const ROW_TOP = -100;
const ROW_STEP = 34;
const ROW_SIZE = 20;
const ROW_MIN_SIZE = 10;
const MEDAL_X = -150;
const MEDAL_SIZE = 24;
const MEDAL_GAP = 8;
const ROW_WIDTH = 2 * (-(MEDAL_X + MEDAL_SIZE / 2) - MEDAL_GAP);

interface RowText {
  readonly text: string;
  readonly width: number;
  setText(value: string): RowText;
  setFontSize(size: number): RowText;
  setColor(color: string): RowText;
  setAlpha(alpha: number): RowText;
  setVisible(visible: boolean): RowText;
}

interface Medal {
  setTint(tint: number): Medal;
  setAlpha(alpha: number): Medal;
  setVisible(visible: boolean): Medal;
}

export interface ResultParts {
  rows: RowText[];
  medals: Medal[];
  best: { setText(value: string): unknown };
  skip: CeremonySkip;
}

export class ResultPanel {
  private readonly ceremony: ResultCeremony;

  constructor(
    readonly panel: OverlayPanel,
    private readonly parts: ResultParts,
    scene: { tweens: FxTweens; time: Pick<FxTime, 'delayedCall'> },
    private readonly celebration: Celebration,
    cue: (winner: boolean) => void,
  ) {
    const rows = parts.rows.map((text, row) => ({ text, medal: parts.medals[row] }));
    this.ceremony = new ResultCeremony(scene, rows, parts.skip, celebration, cue);
  }

  render(lines: ResultLine[], best: string): void {
    const midCeremony = this.ceremony.running;
    this.parts.rows.forEach((text, row) => {
      const line = lines[row];
      const medal = this.parts.medals[row];
      if (line === undefined) {
        text.setText('').setVisible(false);
        medal.setVisible(false);
        return;
      }
      this.paintRow(text, medal, line);
      if (midCeremony) return;
      text.setAlpha(1);
      medal.setAlpha(1);
    });
    if (midCeremony) this.ceremony.refresh(lines);
    this.parts.best.setText(best);
  }

  celebrate(lines: ResultLine[]): void {
    this.ceremony.play(lines.map(({ row, entry }) => ({ row, entry })));
  }

  setActive(active: boolean): void {
    if (!active) {
      this.ceremony.finish();
      this.celebration.stop();
    }
    this.panel.setActive(active);
  }

  private paintRow(text: RowText, medal: Medal, line: ResultLine): void {
    if (line.tint === null) medal.setVisible(false);
    else medal.setTint(line.tint).setVisible(true);
    repaintText(text, resultRowText(line.entry));
    const measure = (size: number) => text.setFontSize(size).width;
    text.setFontSize(fitFontSize(measure, ROW_WIDTH, ROW_SIZE, ROW_MIN_SIZE));
    text.setColor(PLAYER_TEXT_CSS[line.seat]).setVisible(true);
  }
}

export interface ResultActions {
  reset(): void;
  menu(): void;
  cue(winner: boolean): void;
}

function buildRows(scene: Phaser.Scene) {
  const y = (row: number) => ROW_TOP + row * ROW_STEP;
  return {
    rows: Array.from({ length: SEAT_COUNT }, (_, row) =>
      scene.add.text(0, y(row), '', { ...TEXT_STYLE, fontSize: `${ROW_SIZE}px` }).setOrigin(0.5),
    ),
    medals: Array.from({ length: SEAT_COUNT }, (_, row) =>
      scene.add
        .image(MEDAL_X, y(row), MEDAL_ICON)
        .setDisplaySize(MEDAL_SIZE, MEDAL_SIZE)
        .setVisible(false),
    ),
  };
}

function buildButton(
  scene: Phaser.Scene,
  y: number,
  text: string,
  variant: 'primary' | 'ghost',
  onPress: () => void,
) {
  const button = makeButton(scene, 0, y, 220, 56, text, variant, 24);
  button.image.on('pointerdown', onPress);
  addPressEffect(scene, button);
  return button;
}

export function buildResultPanel(scene: Phaser.Scene, actions: ResultActions): ResultPanel {
  const title = scene.add
    .text(0, -170, 'ゴール！', { ...TEXT_STYLE, fontSize: '34px', color: ACCENT_TEXT_CSS })
    .setOrigin(0.5);
  const { rows, medals } = buildRows(scene);
  const best = scene.add
    .text(0, 56, '', { ...TEXT_STYLE, fontSize: '20px', color: DIM })
    .setOrigin(0.5);
  const reset = buildButton(scene, 116, 'リセット', 'primary', actions.reset);
  const toMenu = buildButton(scene, 182, 'メニューへ', 'ghost', actions.menu);
  const confetti = confettiEmitter(scene, 0, -240);
  const celebration = createCelebration(scene.time, confetti);

  const overlay = buildOverlay(
    scene,
    { key: 'life-panel-result', width: WIDTH - 80, height: 420 },
    [
      title,
      ...rows,
      ...medals,
      best,
      reset.image,
      reset.label,
      toMenu.image,
      toMenu.label,
      confetti,
    ],
  );
  const panel = new OverlayPanel(scene, overlay, [reset.image, toMenu.image]);
  const parts = { rows, medals, best, skip: overlay.dim };
  return new ResultPanel(panel, parts, scene, celebration, actions.cue);
}

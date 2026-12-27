import { SEAT_COUNT } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { repaintText } from '../../fontReady';
import { addPressEffect, fitFontSize, makeButton } from '../../lifeChrome';
import { resultRowText } from '../../lifeResult';
import { MEDAL_ICON, TIER_GLOW } from '../../lifeTheme';
import { PLAYER_TEXT_CSS } from '../../playerColors';
import { px, TYPE } from '../../typeScale';
import { buildBadgeStrip } from '../badgeStrip';
import type { Badge } from '../badges';
import { type CeremonyCue, ceremonyPlan } from '../fxPlan';
import type { FxTime, FxTweens } from '../fxScene';
import { glowHalo, type Halo } from '../halo';
import { buildOverlay, OverlayPanel } from '../overlay';
import { ACCENT_TEXT_CSS, DIM, TEXT_STYLE } from '../panelStyle';
import { type Celebration, confettiEmitter, createCelebration } from '../particles';
import { type CeremonySkip, type Fanfare, ResultCeremony } from './ceremony';
import type { ResultLine } from './resultView';

const ROW_TOP = -128;
const ROW_STEP = 50;
const BADGE_LINE = 22;
const ROW_SIZE = TYPE.label;
const ROW_MIN_SIZE = TYPE.caption;
const MEDAL_X = -150;
const MEDAL_SIZE = 24;
const MEDAL_GAP = 8;
const ROW_WIDTH = 2 * (-(MEDAL_X + MEDAL_SIZE / 2) - MEDAL_GAP);
const RUNNER_UP_POP = 8;
const CROWN_COLOR = TIER_GLOW.great;

interface RowText {
  readonly text: string;
  readonly width: number;
  setText(value: string): RowText;
  setFontSize(size: number): RowText;
  setColor(color: string): RowText;
  setAlpha(alpha: number): RowText;
  setVisible(visible: boolean): RowText;
}

interface Fadeable {
  setAlpha(alpha: number): unknown;
}

interface RowBadges {
  show(badges: Badge[]): number;
  setX(x: number): unknown;
  setVisible(visible: boolean): unknown;
}

interface Medal {
  setTint(tint: number): Medal;
  setAlpha(alpha: number): Medal;
  setVisible(visible: boolean): Medal;
}

export interface ResultParts {
  rows: RowText[];
  medals: Medal[];
  badges: RowBadges[];
  badgeLayers: Fadeable[];
  best: { setText(value: string): unknown };
  skip: CeremonySkip;
  crowns: Halo[];
}

export interface ResultCues {
  cue(winner: boolean): void;
  reducedMotion(): boolean;
}

export class ResultPanel {
  private rowSize: number = ROW_SIZE;
  private readonly ceremony: ResultCeremony;

  constructor(
    readonly panel: OverlayPanel,
    private readonly parts: ResultParts,
    scene: { tweens: FxTweens; time: Pick<FxTime, 'delayedCall'> },
    private readonly celebration: Celebration,
    private readonly cues: ResultCues,
  ) {
    const rows = parts.rows.map((text, row) => ({
      text,
      marks: [parts.medals[row], parts.badgeLayers[row]],
    }));
    this.ceremony = new ResultCeremony(scene, rows, parts.skip, this.fanfare(), (winner) =>
      cues.cue(winner),
    );
  }

  render(lines: ResultLine[], best: string): void {
    const midCeremony = this.ceremony.running;
    this.sizeRows(lines);
    this.parts.rows.forEach((text, row) => {
      const line = lines[row];
      const medal = this.parts.medals[row];
      const badges = this.parts.badges[row];
      if (line === undefined) {
        text.setText('').setVisible(false);
        medal.setVisible(false);
        badges.setVisible(false);
        return;
      }
      this.paintRow(text, medal, line);
      const stripWidth = badges.show(line.entry.badges);
      badges.setX(-stripWidth / 2);
      badges.setVisible(stripWidth > 0);
      if (midCeremony) return;
      text.setAlpha(1);
      medal.setAlpha(1);
      this.parts.badgeLayers[row].setAlpha(1);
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
      for (const crown of this.parts.crowns) crown.hide();
    }
    this.panel.setActive(active);
  }

  private fanfare(): Fanfare {
    const play = (cues: CeremonyCue[], row: number | null) => {
      for (const cue of cues) this.cheer(cue, row);
    };
    const reducedMotion = () => this.cues.reducedMotion();
    return {
      winner: (row) => play(ceremonyPlan({ winner: true, reducedMotion: reducedMotion() }), row),
      runnerUp: () => play(ceremonyPlan({ winner: false, reducedMotion: reducedMotion() }), null),
      crown: (row) => this.parts.crowns[row]?.show(CROWN_COLOR),
    };
  }

  private cheer(cue: CeremonyCue, row: number | null): void {
    if (cue.kind === 'podium') {
      if (row !== null) this.parts.crowns[row]?.show(CROWN_COLOR);
    } else if (cue.kind === 'confetti') this.celebration.celebrate();
    else this.celebration.pop(RUNNER_UP_POP);
  }

  private paintRow(text: RowText, medal: Medal, line: ResultLine): void {
    if (line.tint === null) medal.setVisible(false);
    else medal.setTint(line.tint).setVisible(true);
    text.setFontSize(this.rowSize);
    repaintText(text, resultRowText(line.entry));
    text.setColor(PLAYER_TEXT_CSS[line.seat]).setVisible(true);
  }

  private sizeRows(lines: ResultLine[]): void {
    const fits = lines.map((line, row) => {
      const text = this.parts.rows[row];
      if (text === undefined) return ROW_SIZE;
      repaintText(text, resultRowText(line.entry));
      const measure = (size: number) => text.setFontSize(size).width;
      return fitFontSize(measure, ROW_WIDTH, ROW_SIZE, ROW_MIN_SIZE);
    });
    this.rowSize = Math.min(ROW_SIZE, ...fits);
  }
}

export interface ResultActions extends ResultCues {
  reset(): void;
  menu(): void;
}

function buildRows(scene: Phaser.Scene) {
  const y = (row: number) => ROW_TOP + row * ROW_STEP;
  return {
    rows: Array.from({ length: SEAT_COUNT }, (_, row) =>
      scene.add.text(0, y(row), '', { ...TEXT_STYLE, fontSize: `${ROW_SIZE}px` }).setOrigin(0.5),
    ),
    strips: Array.from({ length: SEAT_COUNT }, (_, row) =>
      buildBadgeStrip(scene, 0, y(row) + BADGE_LINE),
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
  const button = makeButton(scene, 0, y, 220, 56, text, variant, TYPE.label);
  button.image.on('pointerdown', onPress);
  addPressEffect(scene, button);
  return button;
}

export function buildResultPanel(scene: Phaser.Scene, actions: ResultActions): ResultPanel {
  const title = scene.add
    .text(0, -170, 'ゴール！', {
      ...TEXT_STYLE,
      fontSize: px(TYPE.display),
      color: ACCENT_TEXT_CSS,
    })
    .setOrigin(0.5);
  const { rows, medals, strips } = buildRows(scene);
  const badgeLayers = strips.map((strip) => strip.container);
  const best = scene.add
    .text(0, 72, '', { ...TEXT_STYLE, fontSize: px(TYPE.label), color: DIM })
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
      ...badgeLayers,
      best,
      reset.image,
      reset.label,
      toMenu.image,
      toMenu.label,
      confetti,
    ],
  );
  const panel = new OverlayPanel(scene, overlay, [reset.image, toMenu.image]);
  const parts = {
    rows,
    medals,
    badges: strips.map((strip) => strip.strip),
    badgeLayers,
    best,
    skip: overlay.dim,
    crowns: rows.map((row) => glowHalo(row)),
  };
  return new ResultPanel(panel, parts, scene, celebration, actions);
}

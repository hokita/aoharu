import { SEAT_COUNT } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { HEIGHT, WIDTH } from '../../../gameConfig';
import { repaintText } from '../../fontReady';
import { fitFontSize } from '../../lifeChrome';
import { resultRowText } from '../../lifeResult';
import { MEDAL_ICON, TIER_GLOW } from '../../lifeTheme';
import { PLAYER_TEXT_CSS } from '../../playerColors';
import { addButton, addHeading, BUTTON_HEIGHT } from '../../sheet/controls';
import { SHEET_INSET } from '../../sheet/layout';
import { drawDivider } from '../../sheet/shapes';
import { SURFACES } from '../../sheet/surface';
import { sheetText } from '../../sheet/text';
import { TYPE } from '../../typeScale';
import { buildBadgeStrip } from '../badgeStrip';
import type { Badge } from '../badges';
import { type CeremonyCue, ceremonyPlan } from '../fxPlan';
import type { FxTime, FxTweens } from '../fxScene';
import { glowHalo, type Halo } from '../halo';
import { buildSheetOverlay, liveHittable, OverlayPanel } from '../overlay';
import { type Celebration, confettiEmitter, createCelebration } from '../particles';
import { type CeremonySkip, type Fanfare, ResultCeremony } from './ceremony';
import {
  RESULT_VIEW_COPY,
  type ResultLine,
  resultCaption,
  resultHeadingLayout,
} from './resultView';

const AGAIN_LABEL = 'もういちど あそぶ';
const MENU_LABEL = 'メニューへ';
export const RESULT_COPY = [AGAIN_LABEL, MENU_LABEL, ...RESULT_VIEW_COPY];
const SHEET_TOP = 96;
const CAPTION_Y = SHEET_TOP + 28;
const HEADING_Y = SHEET_TOP + 48;
const ROW_TOP = SHEET_TOP + 120;
export const RESULT_ROWS_TOP = ROW_TOP;
export const RESULT_HEADING_WIDTH = WIDTH - 2 * SHEET_INSET;
const HEADING_LINE = TYPE.label * 1.5;
export const RESULT_HEADING_BOTTOM = HEADING_Y + 2 * HEADING_LINE;
const ROW_STEP = 64;
const NAME_LINE = 22;
const BADGE_LINE = 46;
const ROW_SIZE = TYPE.label;
const ROW_MIN_SIZE = TYPE.caption;
const MEDAL_SIZE = 24;
const MEDAL_GAP = 8;
const MEDAL_X = SHEET_INSET + MEDAL_SIZE / 2;
export const RESULT_ROW_LEFT = SHEET_INSET + MEDAL_SIZE + MEDAL_GAP;
const ROW_WIDTH = WIDTH - SHEET_INSET - RESULT_ROW_LEFT;
const BEST_Y = ROW_TOP + SEAT_COUNT * ROW_STEP + 16;
const MENU_Y = HEIGHT - 24 - BUTTON_HEIGHT;
const AGAIN_Y = MENU_Y - 12 - BUTTON_HEIGHT;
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
  heading: Fadeable & {
    readonly text: string;
    readonly width: number;
    setText(value: string): unknown;
    setFontSize(size: number): unknown;
  };
  caption: Fadeable & { readonly text: string; setText(value: string): unknown };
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
  private winnerRows: number[] = [];

  constructor(
    readonly panel: OverlayPanel,
    private readonly parts: ResultParts,
    scene: { tweens: FxTweens; time: Pick<FxTime, 'delayedCall'> },
    private readonly celebration: Celebration,
    private readonly cues: ResultCues,
  ) {
    const winnerMarks = [parts.heading, parts.caption];
    const rows = parts.rows.map((text, row) => ({
      text,
      marks: [parts.medals[row], parts.badgeLayers[row], ...(row === 0 ? winnerMarks : [])],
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
      badges.setX(RESULT_ROW_LEFT);
      badges.setVisible(stripWidth > 0);
      if (midCeremony) return;
      text.setAlpha(1);
      medal.setAlpha(1);
      this.parts.badgeLayers[row].setAlpha(1);
    });
    if (midCeremony) this.ceremony.refresh(lines);
    else {
      this.parts.heading.setAlpha(1);
      this.parts.caption.setAlpha(1);
    }
    this.parts.best.setText(best);
    this.paintHeading(lines);
    repaintText(this.parts.caption, resultCaption(lines));
  }

  celebrate(lines: ResultLine[]): void {
    this.winnerRows = lines.filter((line) => line.entry.rank === 1).map((line) => line.row);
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
    const play = (cues: CeremonyCue[]) => {
      for (const cue of cues) this.cheer(cue);
    };
    const reducedMotion = () => this.cues.reducedMotion();
    return {
      winner: () => play(ceremonyPlan({ winner: true, reducedMotion: reducedMotion() })),
      runnerUp: () => play(ceremonyPlan({ winner: false, reducedMotion: reducedMotion() })),
      crown: () => this.crownWinners(),
    };
  }

  private crownWinners(): void {
    for (const row of this.winnerRows) this.parts.crowns[row]?.show(CROWN_COLOR);
  }

  private cheer(cue: CeremonyCue): void {
    if (cue.kind === 'podium') this.crownWinners();
    else if (cue.kind === 'confetti') this.celebration.celebrate();
    else this.celebration.pop(RUNNER_UP_POP);
  }

  private paintHeading(lines: ResultLine[]): void {
    const { heading } = this.parts;
    const measure = (text: string, size: number) => {
      heading.setFontSize(size);
      repaintText(heading, text);
      return heading.width;
    };
    const layout = resultHeadingLayout(lines, measure, RESULT_HEADING_WIDTH);
    heading.setFontSize(layout.size);
    repaintText(heading, layout.text);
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
      sheetText(
        scene,
        RESULT_ROW_LEFT,
        y(row) + NAME_LINE,
        '',
        ROW_SIZE,
        SURFACES.paper.ink,
      ).setOrigin(0, 0.5),
    ),
    strips: Array.from({ length: SEAT_COUNT }, (_, row) =>
      buildBadgeStrip(scene, 0, y(row) + BADGE_LINE),
    ),
    medals: Array.from({ length: SEAT_COUNT }, (_, row) =>
      scene.add
        .image(MEDAL_X, y(row) + NAME_LINE, MEDAL_ICON)
        .setDisplaySize(MEDAL_SIZE, MEDAL_SIZE)
        .setVisible(false),
    ),
  };
}

function drawRowRules(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const rules = scene.add.graphics();
  for (let row = 1; row < SEAT_COUNT; row++) {
    drawDivider(
      rules,
      { left: SHEET_INSET, right: WIDTH - SHEET_INSET, y: ROW_TOP + row * ROW_STEP },
      'paper',
    );
  }
  return rules;
}

export function buildResultPanel(scene: Phaser.Scene, actions: ResultActions): ResultPanel {
  const overlay = buildSheetOverlay(scene, SHEET_TOP);
  const { sheet } = overlay;
  const { ink, mute } = SURFACES.paper;
  const caption = sheetText(scene, SHEET_INSET, CAPTION_Y, '', TYPE.caption, mute);
  const heading = addHeading(scene, sheet, HEADING_Y, '');
  const { rows, medals, strips } = buildRows(scene);
  const badgeLayers = strips.map((strip) => strip.container);
  const best = sheetText(scene, SHEET_INSET, BEST_Y, '', TYPE.caption, mute);
  const confetti = confettiEmitter(scene, WIDTH / 2, SHEET_TOP);
  sheet.container.add([
    caption,
    drawRowRules(scene),
    ...rows,
    ...medals,
    ...badgeLayers,
    best,
    confetti,
  ]);
  const again = addButton(scene, sheet, {
    y: AGAIN_Y,
    label: AGAIN_LABEL,
    kind: 'primary',
    onTap: actions.reset,
  });
  const toMenu = addButton(scene, sheet, {
    y: MENU_Y,
    label: MENU_LABEL,
    kind: 'secondary',
    onTap: actions.menu,
  });
  const buttons = [again, toMenu].map(liveHittable);
  for (const button of buttons) button.disableInteractive();
  heading.setColor(ink);
  const celebration = createCelebration(scene.time, confetti);
  const panel = new OverlayPanel(scene, overlay, buttons, {
    dimCatchesTaps: false,
    entrance: 'fade',
  });
  const parts = {
    rows,
    medals,
    badges: strips.map((strip) => strip.strip),
    badgeLayers,
    best,
    heading,
    caption,
    skip: overlay.dim,
    crowns: rows.map((row) => glowHalo(row)),
  };
  return new ResultPanel(panel, parts, scene, celebration, actions);
}

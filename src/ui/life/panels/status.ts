import type { LifeState } from '@aoharu/life-core';
import {
  childrenOf,
  jobById,
  partnerNameOf,
  partnerOf,
  type Room,
  SEAT_COUNT,
  STAT_KEYS,
  STAT_LABELS,
  seatOfPlayer,
} from '@aoharu/life-core';
import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { repaintText } from '../../fontReady';
import { PAWN_TEXTURES } from '../../lifeTextures';
import { PLAYER_TEXT_CSS } from '../../playerColors';
import { addBackLink, addHeading } from '../../sheet/controls';
import { SHEET_INSET } from '../../sheet/layout';
import { drawDivider } from '../../sheet/shapes';
import { SURFACES } from '../../sheet/surface';
import { sheetText } from '../../sheet/text';
import { TYPE, type TypeStep } from '../../typeScale';
import { buildBadgeStrip } from '../badgeStrip';
import { type Badge, familyBadges } from '../badges';
import { buildSheetOverlay, liveHittable, OverlayPanel } from '../overlay';
import { STAT_COLUMNS } from '../panelStyle';

const SHEET_TOP = 96;
const BACK_Y = SHEET_TOP + 12;
const HEADING_Y = SHEET_TOP + 60;
const ROWS_TOP = SHEET_TOP + 112;
const ROW_HEIGHT = 128;
const PAWN_X = SHEET_INSET + 16;
const TEXT_LEFT = SHEET_INSET + 48;
const NAME_RIGHT = WIDTH - SHEET_INSET;
const DIVIDER_LIFT = 4;
export const STATUS_ROWS_BOTTOM = ROWS_TOP + SEAT_COUNT * ROW_HEIGHT;

export interface StatusRowLines {
  top: number;
  pawn: number;
  name: number;
  stats: [number, number];
  family: number;
  job: number;
  bottom: number;
}

export function statusRowLines(row: number): StatusRowLines {
  const top = ROWS_TOP + row * ROW_HEIGHT;
  return {
    top,
    pawn: top + 40,
    name: top + 16,
    stats: [top + 42, top + 64],
    family: top + 86,
    job: top + 108,
    bottom: top + ROW_HEIGHT,
  };
}

export interface StatusName {
  lead: string;
  player: string;
  tail: string;
}

export interface StatusRowView {
  name: string;
  nameParts: StatusName;
  seat: number;
  job: string;
  lines: string[];
  badges: Badge[];
}

export function statusRows(state: LifeState, room: Room, mine: number | null): StatusRowView[] {
  return state.players.map((player, index) => {
    const turn = index === state.turn ? '▶ ' : '';
    const you = index === mine ? '（あなた）' : '';
    return {
      name: `${turn}${player.name}${you}`,
      nameParts: { lead: turn, player: player.name, tail: you },
      badges: familyBadges(partnerOf(player), childrenOf(player), partnerNameOf(player)),
      seat: seatOfPlayer(room, index) ?? index,
      job: jobById(player.job)?.label ?? '',
      lines: [0, 1].map((half) =>
        STAT_KEYS.slice(half * STAT_COLUMNS, half * STAT_COLUMNS + STAT_COLUMNS)
          .map((key) => `${STAT_LABELS[key]} ${player.stats[key]}`)
          .join('  '),
      ),
    };
  });
}

const NAME_SIZES: TypeStep[] = [TYPE.label, TYPE.body];
const ELLIPSIS = '…';

export function fitStatusName(
  name: StatusName,
  measure: (text: string, size: TypeStep) => number,
  maxWidth: number,
): { text: string; size: TypeStep } {
  const whole = `${name.lead}${name.player}${name.tail}`;
  for (const size of NAME_SIZES) {
    if (measure(whole, size) <= maxWidth) return { text: whole, size };
  }
  const size = NAME_SIZES[NAME_SIZES.length - 1];
  const chars = [...name.player];
  for (let kept = chars.length - 1; kept > 1; kept--) {
    const text = `${name.lead}${chars.slice(0, kept).join('')}${ELLIPSIS}${name.tail}`;
    if (measure(text, size) <= maxWidth) return { text, size };
  }
  return { text: `${name.lead}${chars[0] ?? ''}${ELLIPSIS}${name.tail}`, size };
}

interface Label {
  readonly text: string;
  setText(value: string): Label;
  setVisible(visible: boolean): Label;
  setColor(color: string): Label;
}

interface StatusRowObjects {
  pawn: {
    setTexture(key: string): { setVisible(visible: boolean): unknown };
    setVisible(visible: boolean): unknown;
  };
  name: Label & { readonly width: number; readonly x: number; setFontSize(size: number): unknown };
  job: Label & { setY(y: number): unknown };
  lines: Label[];
  slots: Pick<StatusRowLines, 'family' | 'job'>;
  badges: {
    show(badges: Badge[]): number;
    setX(x: number): unknown;
    setVisible(visible: boolean): unknown;
  };
}

export function paintStatusRow(row: StatusRowObjects, view: StatusRowView | undefined): void {
  if (view === undefined) {
    row.pawn.setVisible(false);
    row.badges.setVisible(false);
    row.name.setText('').setVisible(false);
    row.job.setText('').setVisible(false);
    for (const line of row.lines) line.setText('').setVisible(false);
    return;
  }
  const stripWidth = row.badges.show(view.badges);
  const measure = (text: string, size: TypeStep) => {
    row.name.setFontSize(size);
    repaintText(row.name, text);
    return row.name.width;
  };
  const fitted = fitStatusName(view.nameParts, measure, NAME_RIGHT - row.name.x);
  row.name.setFontSize(fitted.size);
  repaintText(row.name, fitted.text);
  row.name.setColor(PLAYER_TEXT_CSS[view.seat]).setVisible(true);
  row.badges.setX(row.name.x);
  row.badges.setVisible(stripWidth > 0);
  row.pawn.setTexture(PAWN_TEXTURES[view.seat]).setVisible(true);
  row.job.setText(view.job).setVisible(true);
  row.job.setY(stripWidth > 0 ? row.slots.job : row.slots.family);
  row.lines.forEach((line, half) => {
    line.setText(view.lines[half] ?? '').setVisible(true);
  });
}

function buildRow(scene: Phaser.Scene, row: number) {
  const lines = statusRowLines(row);
  const badges = buildBadgeStrip(scene, 0, lines.family);
  const { ink, mute } = SURFACES.paper;
  const text = (y: number, size: TypeStep, color: string) =>
    sheetText(scene, TEXT_LEFT, y, '', size, color).setOrigin(0, 0.5);
  return {
    pawn: scene.add.image(PAWN_X, lines.pawn, PAWN_TEXTURES[0]).setScale(0.8).setVisible(false),
    name: text(lines.name, TYPE.label, ink),
    badges: badges.strip,
    badgeLayer: badges.container,
    lines: lines.stats.map((y) => text(y, TYPE.body, mute)),
    job: text(lines.job, TYPE.caption, mute).setVisible(false),
    slots: lines,
  };
}

function drawRowRules(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const rules = scene.add.graphics();
  for (let row = 1; row < SEAT_COUNT; row++) {
    const y = statusRowLines(row).top - DIVIDER_LIFT;
    drawDivider(rules, { left: SHEET_INSET, right: WIDTH - SHEET_INSET, y }, 'paper');
  }
  return rules;
}

export class StatusPanel {
  readonly panel: OverlayPanel;
  private readonly rows: ReturnType<typeof buildRow>[];

  constructor(scene: Phaser.Scene, onClose: () => void) {
    const overlay = buildSheetOverlay(scene, SHEET_TOP);
    const { sheet } = overlay;
    const back = addBackLink(scene, sheet, BACK_Y, 'もどる', onClose);
    addHeading(scene, sheet, HEADING_Y, 'みんなのステータス');
    this.rows = Array.from({ length: SEAT_COUNT }, (_, row) => buildRow(scene, row));
    sheet.container.add([
      drawRowRules(scene),
      ...this.rows.flatMap((row) => [row.pawn, row.name, row.badgeLayer, row.job, ...row.lines]),
    ]);
    const close = liveHittable(back);
    close.disableInteractive();
    this.panel = new OverlayPanel(scene, overlay, [close], {
      dimCatchesTaps: false,
      entrance: 'fade',
    });
  }

  render(views: StatusRowView[]): void {
    this.rows.forEach((row, index) => {
      paintStatusRow(row, views[index]);
    });
  }
}

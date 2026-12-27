import type { LifeState } from '@aoharu/life-core';
import {
  childrenOf,
  jobById,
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
import { addPressEffect, makeButton } from '../../lifeChrome';
import { PAWN_TEXTURES } from '../../lifeTextures';
import { PLAYER_TEXT_CSS } from '../../playerColors';
import { px, TYPE, type TypeStep } from '../../typeScale';
import { besideText, buildBadgeStrip } from '../badgeStrip';
import { type Badge, familyBadges } from '../badges';
import { buildOverlay, OverlayPanel } from '../overlay';
import { DIM, STAT_COLUMNS, TEXT_STYLE } from '../panelStyle';

const ROW_HEIGHT = 76;

export interface StatusRowView {
  name: string;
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
      badges: familyBadges(partnerOf(player), childrenOf(player)),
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
  name: Label & { readonly width: number; setX(x: number): unknown };
  job: Label;
  lines: Label[];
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
  repaintText(row.name, view.name);
  row.name.setColor(PLAYER_TEXT_CSS[view.seat]).setVisible(true);
  const stripWidth = row.badges.show(view.badges);
  const { textX, stripX } = besideText(row.name.width, stripWidth);
  row.name.setX(textX);
  row.badges.setX(stripX);
  row.badges.setVisible(stripWidth > 0);
  row.pawn.setTexture(PAWN_TEXTURES[view.seat]).setVisible(true);
  row.job.setText(view.job).setVisible(true);
  row.lines.forEach((line, half) => {
    line.setText(view.lines[half] ?? '').setVisible(true);
  });
}

function buildRow(scene: Phaser.Scene, row: number) {
  const top = -155 + row * ROW_HEIGHT;
  const badges = buildBadgeStrip(scene, 0, top);
  const text = (x: number, y: number, size: TypeStep, color?: string) =>
    scene.add
      .text(x, y, '', { ...TEXT_STYLE, fontSize: px(size), ...(color ? { color } : {}) })
      .setOrigin(0.5);
  return {
    pawn: scene.add
      .image(-150, top + 22, PAWN_TEXTURES[0])
      .setScale(0.8)
      .setVisible(false),
    name: text(0, top, TYPE.label),
    badges: badges.strip,
    badgeLayer: badges.container,
    job: text(-150, top + 48, TYPE.caption, DIM).setVisible(false),
    lines: [0, 1].map((line) => text(0, top + 26 + line * 22, TYPE.body, DIM)),
  };
}

export class StatusPanel {
  readonly panel: OverlayPanel;
  private readonly rows: ReturnType<typeof buildRow>[];

  constructor(scene: Phaser.Scene, onClose: () => void) {
    const title = scene.add
      .text(0, -205, 'ステータス', { ...TEXT_STYLE, fontSize: px(TYPE.title) })
      .setOrigin(0.5);
    this.rows = Array.from({ length: SEAT_COUNT }, (_, row) => buildRow(scene, row));
    const close = makeButton(scene, 0, 190, 220, 52, 'とじる', 'primary', TYPE.label);
    close.image.on('pointerdown', onClose);
    addPressEffect(scene, close);

    const parts = buildOverlay(
      scene,
      { key: 'life-panel-status', width: WIDTH - 60, height: 470 },
      [
        title,
        ...this.rows.flatMap((row) => [row.pawn, row.name, row.badgeLayer, row.job, ...row.lines]),
        close.image,
        close.label,
      ],
    );
    this.panel = new OverlayPanel(scene, parts, [close.image]);
  }

  render(views: StatusRowView[]): void {
    this.rows.forEach((row, index) => {
      paintStatusRow(row, views[index]);
    });
  }
}

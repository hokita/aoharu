import type Phaser from 'phaser';

import { jobById } from '../../../core/life/jobs';
import { childrenOf, familyBadge, partnerOf } from '../../../core/life/romance';
import { type Room, SEAT_COUNT, seatOfPlayer } from '../../../core/life/room';
import type { LifeState } from '../../../core/life/state';
import { STAT_KEYS, STAT_LABELS } from '../../../core/life/stats';
import { WIDTH } from '../../../gameConfig';
import { repaintText } from '../../fontReady';
import { addPressEffect, makeButton } from '../../lifeChrome';
import { PAWN_TEXTURES } from '../../lifeTextures';
import { PLAYER_TEXT_CSS } from '../../playerColors';
import { buildOverlay, OverlayPanel } from '../overlay';
import { DIM, STAT_COLUMNS, TEXT_STYLE } from '../panelStyle';

const ROW_HEIGHT = 76;

export interface StatusRowView {
  name: string;
  seat: number;
  job: string;
  lines: string[];
}

export function statusRows(state: LifeState, room: Room, mine: number | null): StatusRowView[] {
  return state.players.map((player, index) => {
    const turn = index === state.turn ? '▶ ' : '';
    const you = index === mine ? '（あなた）' : '';
    const family = familyBadge(partnerOf(player), childrenOf(player));
    return {
      name: `${turn}${player.name}${family}${you}`,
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
  name: Label;
  job: Label;
  lines: Label[];
}

export function paintStatusRow(row: StatusRowObjects, view: StatusRowView | undefined): void {
  if (view === undefined) {
    row.pawn.setVisible(false);
    row.name.setText('').setVisible(false);
    row.job.setText('').setVisible(false);
    for (const line of row.lines) line.setText('').setVisible(false);
    return;
  }
  repaintText(row.name, view.name);
  row.name.setColor(PLAYER_TEXT_CSS[view.seat]).setVisible(true);
  row.pawn.setTexture(PAWN_TEXTURES[view.seat]).setVisible(true);
  row.job.setText(view.job).setVisible(true);
  row.lines.forEach((line, half) => {
    line.setText(view.lines[half] ?? '').setVisible(true);
  });
}

function buildRow(scene: Phaser.Scene, row: number) {
  const top = -155 + row * ROW_HEIGHT;
  const text = (x: number, y: number, size: number, color?: string) =>
    scene.add
      .text(x, y, '', { ...TEXT_STYLE, fontSize: `${size}px`, ...(color ? { color } : {}) })
      .setOrigin(0.5);
  return {
    pawn: scene.add
      .image(-150, top + 22, PAWN_TEXTURES[0])
      .setScale(0.8)
      .setVisible(false),
    name: text(0, top, 19),
    job: text(-150, top + 48, 11, DIM).setVisible(false),
    lines: [0, 1].map((line) => text(0, top + 26 + line * 22, 15, DIM)),
  };
}

export class StatusPanel {
  readonly panel: OverlayPanel;
  private readonly rows: ReturnType<typeof buildRow>[];

  constructor(scene: Phaser.Scene, onClose: () => void) {
    const title = scene.add
      .text(0, -205, 'ステータス', { ...TEXT_STYLE, fontSize: '28px' })
      .setOrigin(0.5);
    this.rows = Array.from({ length: SEAT_COUNT }, (_, row) => buildRow(scene, row));
    const close = makeButton(scene, 0, 190, 220, 52, 'とじる', 'primary', 24);
    close.image.on('pointerdown', onClose);
    addPressEffect(scene, close);

    const parts = buildOverlay(
      scene,
      { key: 'life-panel-status', width: WIDTH - 60, height: 470 },
      [
        title,
        ...this.rows.flatMap((row) => [row.pawn, row.name, row.job, ...row.lines]),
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

import { STAT_KEYS, STAT_LABELS, type StatKey } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { HEIGHT, WIDTH } from '../../../gameConfig';
import { STAT_ICONS } from '../../lifeTheme';
import { drawSurface } from '../../sheet/shapes';
import { SURFACES } from '../../sheet/surface';
import { sheetText } from '../../sheet/text';
import { TYPE } from '../../typeScale';
import {
  CARD_STRESS_WARN,
  CARD_STRESS_WARN_HEX,
  HUD_SHEET_TOP,
  STAT_COLUMN_WIDTH,
  STAT_ROW_Y,
  STATUS_AREA_BOTTOM,
  STATUS_LINK_Y,
} from '../layout';
import { STAT_COLUMNS } from '../panelStyle';
import { STATUS_HINT, type StatCardView } from './hudView';

export const STRESS_BAR_WIDTH = 38;
const STRESS_BAR_HEIGHT = 6;
const ICON_SIZE = 17;
const ICON_OFFSET = -40;
const TEXT_OFFSET = -16;
const BAR_OFFSET = 24;
const LABEL_RISE = 12;
const VALUE_DROP = 9;
const { ink: INK, mute: MUTE, line: LINE } = SURFACES.paper;
const INK_HEX = Number.parseInt(INK.slice(1), 16);
const SHEET_LEFT = (WIDTH - 3 * STAT_COLUMN_WIDTH) / 2;
const MUTE_HEX = Number.parseInt(MUTE.slice(1), 16);

interface StatText {
  setText(value: string): unknown;
  setColor(color: string): unknown;
}

export interface StatCardParts {
  texts: Record<StatKey, StatText>;
  stressLabel: StatText;
  hint: StatText;
  stressBar: {
    setSize(width: number, height: number): { setFillStyle(fill: number): unknown };
  };
}

export class StatCard {
  constructor(private readonly parts: StatCardParts) {}

  render({ stats, stressRatio, overLimit, hint }: StatCardView): void {
    for (const key of STAT_KEYS) this.parts.texts[key].setText(`${stats[key]}`);
    this.parts.texts.stress.setColor(overLimit ? CARD_STRESS_WARN : INK);
    this.parts.stressLabel.setColor(overLimit ? CARD_STRESS_WARN : MUTE);
    this.parts.hint.setText(hint);
    this.parts.hint.setColor(hint === STATUS_HINT ? MUTE : CARD_STRESS_WARN);
    this.parts.stressBar
      .setSize(STRESS_BAR_WIDTH * stressRatio, STRESS_BAR_HEIGHT)
      .setFillStyle(overLimit ? CARD_STRESS_WARN_HEX : INK_HEX);
  }
}

export function statSpot(key: StatKey) {
  const index = STAT_KEYS.indexOf(key);
  const column = index % STAT_COLUMNS;
  return {
    x: SHEET_LEFT + (column + 0.5) * STAT_COLUMN_WIDTH,
    y: STAT_ROW_Y[Math.floor(index / STAT_COLUMNS)],
  };
}

interface BuiltStat {
  label: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
}

function buildStat(scene: Phaser.Scene, key: StatKey): BuiltStat {
  const { x, y } = statSpot(key);
  scene.add
    .image(x + ICON_OFFSET, y, STAT_ICONS[key])
    .setDisplaySize(ICON_SIZE, ICON_SIZE)
    .setTint(MUTE_HEX);
  const label = sheetText(
    scene,
    x + TEXT_OFFSET,
    y - LABEL_RISE,
    STAT_LABELS[key],
    TYPE.caption,
    MUTE,
  ).setOrigin(0, 0.5);
  const value = sheetText(scene, x + TEXT_OFFSET, y + VALUE_DROP, '', TYPE.body, INK).setOrigin(
    0,
    0.5,
  );
  return { label, value };
}

function buildStressBar(scene: Phaser.Scene): Phaser.GameObjects.Rectangle {
  const { x, y } = statSpot('stress');
  scene.add
    .rectangle(x + BAR_OFFSET, y + VALUE_DROP, STRESS_BAR_WIDTH, STRESS_BAR_HEIGHT, LINE)
    .setOrigin(0, 0.5);
  return scene.add
    .rectangle(x + BAR_OFFSET, y + VALUE_DROP, 0, STRESS_BAR_HEIGHT, INK_HEX)
    .setOrigin(0, 0.5);
}

function buildSheet(scene: Phaser.Scene): void {
  const rect = { x: 0, y: HUD_SHEET_TOP, width: WIDTH, height: HEIGHT - HUD_SHEET_TOP };
  drawSurface(scene.add.graphics(), rect, 'paper', 'top');
}

function buildStatusArea(scene: Phaser.Scene, onTap: () => void) {
  return scene.add
    .rectangle(0, HUD_SHEET_TOP, WIDTH, STATUS_AREA_BOTTOM - HUD_SHEET_TOP, 0x000000, 0)
    .setOrigin(0, 0)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', onTap);
}

export function buildStatCard(scene: Phaser.Scene, onTap: () => void) {
  buildSheet(scene);
  const stat = (key: StatKey) => buildStat(scene, key).value;
  const stress = buildStat(scene, 'stress');
  const texts = {
    money: stat('money'),
    smart: stat('smart'),
    beauty: stat('beauty'),
    art: stat('art'),
    sport: stat('sport'),
    stress: stress.value,
  };
  const stressBar = buildStressBar(scene);
  const hint = sheetText(scene, WIDTH / 2, STATUS_LINK_Y, STATUS_HINT, TYPE.body, MUTE).setOrigin(
    0.5,
  );
  const statusButton = buildStatusArea(scene, onTap);
  const parts = { texts, stressBar, stressLabel: stress.label, hint };
  return { statCard: new StatCard(parts), statusButton };
}

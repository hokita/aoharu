import { STAT_KEYS, STAT_LABELS, type StatKey } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { DAY_INK, DAY_INK_CSS } from '../../lifeChrome';
import { ensureRoundedRect } from '../../lifeTextures';
import { STAT_ICONS } from '../../lifeTheme';
import { px, TYPE } from '../../typeScale';
import {
  CARD_HEIGHT,
  CARD_STRESS_WARN,
  CARD_STRESS_WARN_HEX,
  CARD_WIDTH,
  CARD_X,
  CARD_Y,
} from '../layout';
import { DIM, STAT_COLUMNS, TEXT_STYLE } from '../panelStyle';
import { STATUS_HINT, type StatCardView } from './hudView';

const CARD_RADIUS = 20;
const CARD_HINT_Y = 764;
const STAT_COLUMN_GAP = 126;
const STAT_ROW_Y = [684, 739];
const STRESS_BAR_WIDTH = 38;
const STRESS_BAR_HEIGHT = 6;
const DISC_SIZE = 32;
const DISC_TINT_ALPHA = 0.16;
const ICON_SIZE = 17;
const STAT_DISC_TINTS: Record<StatKey, number> = {
  money: 0xf0b429,
  smart: 0x5b9bd8,
  beauty: 0xf07aa0,
  art: 0xc08457,
  sport: 0x5aab7a,
  stress: 0x8a93b8,
};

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
    this.parts.texts.stress.setColor(overLimit ? CARD_STRESS_WARN : DAY_INK_CSS);
    this.parts.stressLabel.setColor(overLimit ? CARD_STRESS_WARN : DIM);
    this.parts.hint.setText(hint);
    this.parts.hint.setColor(hint === STATUS_HINT ? DIM : CARD_STRESS_WARN);
    this.parts.stressBar
      .setSize(STRESS_BAR_WIDTH * stressRatio, STRESS_BAR_HEIGHT)
      .setFillStyle(overLimit ? CARD_STRESS_WARN_HEX : DAY_INK);
  }
}

function buildCard(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const shadowKey = ensureRoundedRect(
    scene,
    'life-card-shadow',
    CARD_WIDTH,
    CARD_HEIGHT,
    CARD_RADIUS,
    {
      fill: 0x0d1730,
      shadow: false,
    },
  );
  scene.add.image(CARD_X, CARD_Y + 4, shadowKey).setAlpha(0.16);
  const cardKey = ensureRoundedRect(scene, 'life-card', CARD_WIDTH, CARD_HEIGHT, CARD_RADIUS, {
    fill: 0xffffff,
    stroke: 0xe4e9f0,
    shadow: false,
  });
  return scene.add.image(CARD_X, CARD_Y, cardKey);
}

export function statSpot(key: StatKey) {
  const index = STAT_KEYS.indexOf(key);
  const column = index % STAT_COLUMNS;
  return {
    x: CARD_X + (column - (STAT_COLUMNS - 1) / 2) * STAT_COLUMN_GAP,
    y: STAT_ROW_Y[Math.floor(index / STAT_COLUMNS)],
  };
}

interface BuiltStat {
  label: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
}

function buildStat(scene: Phaser.Scene, key: StatKey, discKey: string): BuiltStat {
  const { x, y } = statSpot(key);
  const tint = STAT_DISC_TINTS[key];
  scene.add
    .image(x - 40, y, discKey)
    .setTint(tint)
    .setAlpha(DISC_TINT_ALPHA);
  scene.add
    .image(x - 40, y, STAT_ICONS[key])
    .setDisplaySize(ICON_SIZE, ICON_SIZE)
    .setTint(tint);
  const label = scene.add
    .text(x - 16, y - 12, STAT_LABELS[key], {
      ...TEXT_STYLE,
      fontSize: px(TYPE.caption),
      color: DIM,
    })
    .setOrigin(0, 0.5);
  const value = scene.add
    .text(x - 16, y + 9, '', { ...TEXT_STYLE, fontSize: px(TYPE.body), color: DAY_INK_CSS })
    .setOrigin(0, 0.5);
  return { label, value };
}

function buildStressBar(scene: Phaser.Scene): Phaser.GameObjects.Rectangle {
  const { x, y } = statSpot('stress');
  scene.add
    .rectangle(x + 24, y + 9, STRESS_BAR_WIDTH, STRESS_BAR_HEIGHT, 0xe4e9f0)
    .setOrigin(0, 0.5);
  return scene.add.rectangle(x + 24, y + 9, 0, STRESS_BAR_HEIGHT, DAY_INK).setOrigin(0, 0.5);
}

export function buildStatCard(scene: Phaser.Scene, onTap: () => void) {
  const card = buildCard(scene);
  const discKey = ensureRoundedRect(scene, 'life-stat-disc', DISC_SIZE, DISC_SIZE, DISC_SIZE / 2, {
    fill: 0xffffff,
    shadow: false,
  });
  const stat = (key: StatKey) => buildStat(scene, key, discKey).value;
  const stress = buildStat(scene, 'stress', discKey);
  const texts = {
    money: stat('money'),
    smart: stat('smart'),
    beauty: stat('beauty'),
    art: stat('art'),
    sport: stat('sport'),
    stress: stress.value,
  };
  const stressBar = buildStressBar(scene);
  const statusButton = card.setInteractive({ useHandCursor: true }).on('pointerdown', onTap);
  const hint = scene.add
    .text(CARD_X, CARD_HINT_Y, STATUS_HINT, {
      ...TEXT_STYLE,
      fontSize: px(TYPE.caption),
      color: DIM,
    })
    .setOrigin(0.5);
  const parts = { texts, stressBar, stressLabel: stress.label, hint };
  return { statCard: new StatCard(parts), statusButton };
}

import type { Entry } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { fetchTop } from '../firebase';
import {
  CARD_WIDTH,
  COLLAPSED_CARD_HEIGHT,
  HEADER_HEIGHT,
  RANKING_BODY_HEIGHT,
  RANKING_ROWS,
  rankingRowY,
  TOGGLE_HEIGHT,
} from './menuLayout';
import { MENU_DIM, MENU_FONT, MENU_LINE, MENU_LINE_ALPHA } from './menuStyle';
import { buildRankingRows, RankingList } from './rankingList';
import { px, TYPE, type TypeStep } from './typeScale';

const RANKING_INSET = 28;

export class BoardCache {
  private readonly boards = new Map<string, Promise<Entry[]>>();

  load(gameKey: string): Promise<Entry[]> {
    const cached = this.boards.get(gameKey);
    if (cached) return cached;

    const pending = fetchTop(gameKey).catch((error: unknown) => {
      if (this.boards.get(gameKey) === pending) this.boards.delete(gameKey);
      throw error;
    });
    this.boards.set(gameKey, pending);
    return pending;
  }

  clear(): void {
    this.boards.clear();
  }
}

interface RankingText {
  setText(text: string): RankingText;
  setColor(color: string): RankingText;
  setVisible(visible: boolean): RankingText;
  setAlpha(alpha: number): RankingText;
}

interface RankingParts {
  arrow: RankingText;
  names: RankingText[];
  scores: RankingText[];
  status: RankingText;
}

export class RankingBoard {
  readonly arrow: RankingText;
  readonly body: RankingText[];
  private readonly list: RankingList<RankingText>;

  constructor(private readonly parts: RankingParts) {
    this.arrow = parts.arrow;
    this.list = new RankingList(parts.names, parts.scores);
    this.body = [...this.list.texts, parts.status];
  }

  reset(): void {
    this.parts.status.setText('');
    this.list.placeholder();
  }

  render(entries: Entry[]): void {
    this.list.render(entries);
  }

  fail(): void {
    this.list.hide();
    this.parts.status.setText('ランキングを取得できませんでした');
  }
}

function rowText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: TypeStep,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: MENU_FONT,
    fontSize: px(size),
    color: MENU_DIM,
  });
}

export function buildRanking(
  scene: Phaser.Scene,
  onToggle: () => void,
  children: Phaser.GameObjects.GameObject[],
): RankingBoard {
  const divider = scene.add.rectangle(
    0,
    HEADER_HEIGHT,
    CARD_WIDTH - 24,
    1,
    MENU_LINE,
    MENU_LINE_ALPHA,
  );
  const toggleY = HEADER_HEIGHT + TOGGLE_HEIGHT / 2;
  const toggleLabel = rowText(
    scene,
    -CARD_WIDTH / 2 + 24,
    toggleY,
    'ランキング',
    TYPE.body,
  ).setOrigin(0, 0.5);
  const arrow = rowText(scene, CARD_WIDTH / 2 - 24, toggleY, '▾', TYPE.body).setOrigin(1, 0.5);
  const { names, scores } = buildRankingRows(scene, {
    left: -CARD_WIDTH / 2 + RANKING_INSET,
    right: CARD_WIDTH / 2 - RANKING_INSET,
    rowY: rankingRowY,
    rows: RANKING_ROWS,
    size: TYPE.body,
  });
  const status = rowText(
    scene,
    0,
    COLLAPSED_CARD_HEIGHT + RANKING_BODY_HEIGHT / 2,
    '',
    TYPE.body,
  ).setOrigin(0.5);
  const toggleHit = scene.add
    .rectangle(0, toggleY, CARD_WIDTH, TOGGLE_HEIGHT, 0x000000, 0)
    .setInteractive({ useHandCursor: true });
  toggleHit.on('pointerup', onToggle);

  const body = [...names, ...scores, status];
  for (const object of body) object.setVisible(false);
  children.push(divider, toggleLabel, arrow, ...body, toggleHit);
  return new RankingBoard({ arrow, names, scores, status });
}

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
import { MENU_BRIGHT, MENU_DIM, MENU_FONT, MENU_LINE, MENU_LINE_ALPHA } from './menuStyle';
import { TYPE } from './typeScale';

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

  constructor(private readonly parts: RankingParts) {
    this.arrow = parts.arrow;
    this.body = [...parts.names, ...parts.scores, parts.status];
  }

  reset(): void {
    const { names, scores, status } = this.parts;
    status.setText('');
    names.forEach((row, i) => {
      row
        .setVisible(true)
        .setText(`${i + 1}  ...`)
        .setColor(MENU_DIM);
    });
    scores.forEach((row) => {
      row.setVisible(true).setText('');
    });
  }

  render(entries: Entry[]): void {
    const { names, scores } = this.parts;
    names.forEach((row, i) => {
      const entry: Entry | undefined = entries[i];
      if (!entry) {
        row.setText(`${i + 1}  ---`).setColor(MENU_DIM);
        scores[i].setText('');
        return;
      }
      row.setText(`${i + 1}  ${entry.name}`).setColor(MENU_BRIGHT);
      scores[i].setText(String(entry.score)).setColor(MENU_BRIGHT);
    });
  }

  fail(): void {
    const { names, scores, status } = this.parts;
    for (const row of [...names, ...scores]) row.setVisible(false);
    status.setText('ランキングを取得できませんでした');
  }
}

function rowText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: MENU_FONT,
    fontSize: `${size}px`,
    color: MENU_DIM,
  });
}

function rows(scene: Phaser.Scene) {
  const names: Phaser.GameObjects.Text[] = [];
  const scores: Phaser.GameObjects.Text[] = [];
  for (let i = 0; i < RANKING_ROWS; i++) {
    const y = rankingRowY(i);
    names.push(
      rowText(scene, -CARD_WIDTH / 2 + 28, y, `${i + 1}  ...`, TYPE.body).setOrigin(0, 0.5),
    );
    scores.push(rowText(scene, CARD_WIDTH / 2 - 28, y, '', TYPE.body).setOrigin(1, 0.5));
  }
  return { names, scores };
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
  const { names, scores } = rows(scene);
  const status = rowText(
    scene,
    0,
    COLLAPSED_CARD_HEIGHT + RANKING_BODY_HEIGHT / 2,
    '',
    15,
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

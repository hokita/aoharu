import type { Entry } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { MENU_BRIGHT, MENU_DIM, MENU_FONT } from './menuStyle';
import { px, type TypeStep } from './typeScale';

export const RANKING_COLORS = { entry: MENU_BRIGHT, empty: MENU_DIM, mine: '#ffd76a' } as const;

const LOADING_MARK = '...';
const EMPTY_MARK = '---';

interface RankingText {
  setText(text: string): RankingText;
  setColor(color: string): RankingText;
  setVisible(visible: boolean): RankingText;
}

export interface RankingLook {
  format?: (score: number) => string;
  empty?: string;
}

export class RankingList<T extends RankingText = RankingText> {
  private readonly format: (score: number) => string;
  private readonly empty: string;

  constructor(
    private readonly names: T[],
    private readonly scores: T[],
    look: RankingLook = {},
  ) {
    this.format = look.format ?? String;
    this.empty = look.empty ?? RANKING_COLORS.empty;
  }

  get texts(): T[] {
    return [...this.names, ...this.scores];
  }

  placeholder(): void {
    this.names.forEach((_, row) => {
      this.paint(row, `${row + 1}  ${LOADING_MARK}`, '', this.empty);
    });
    this.show();
  }

  show(): void {
    for (const text of this.texts) text.setVisible(true);
  }

  render(entries: Entry[], mine: number | null = null): void {
    this.names.forEach((_, row) => {
      const entry = entries[row];
      if (entry === undefined) {
        this.paint(row, `${row + 1}  ${EMPTY_MARK}`, '', this.empty);
        return;
      }
      const color = row === mine ? RANKING_COLORS.mine : RANKING_COLORS.entry;
      this.paint(row, `${row + 1}  ${entry.name}`, this.format(entry.score), color);
    });
  }

  hide(): void {
    for (const text of this.texts) text.setVisible(false);
  }

  private paint(row: number, name: string, score: string, color: string): void {
    this.names[row].setText(name).setColor(color);
    this.scores[row].setText(score).setColor(color);
  }
}

export interface RankingLayout {
  left: number;
  right: number;
  rowY: (row: number) => number;
  rows: number;
  size: TypeStep;
}

export function buildRankingRows(
  scene: Phaser.Scene,
  { left, right, rowY, rows, size }: RankingLayout,
): { names: Phaser.GameObjects.Text[]; scores: Phaser.GameObjects.Text[] } {
  const text = (x: number, row: number) =>
    scene.add.text(x, rowY(row), '', {
      fontFamily: MENU_FONT,
      fontSize: px(size),
      color: RANKING_COLORS.empty,
    });
  const names = Array.from({ length: rows }, (_, row) => text(left, row).setOrigin(0, 0.5));
  const scores = Array.from({ length: rows }, (_, row) => text(right, row).setOrigin(1, 0.5));
  return { names, scores };
}

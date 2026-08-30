import { describe, expect, it } from 'vitest';

import { BOARD } from '../core/life/board';
import { HEIGHT, WIDTH } from '../gameConfig';
import { COLUMNS, TILE_SIZE, tileCenter } from '../ui/lifeLayout';

describe('tileCenter', () => {
  it('puts the first square in the top-left of the board', () => {
    const first = tileCenter(0);
    const second = tileCenter(1);

    expect(second.x).toBeGreaterThan(first.x);
    expect(second.y).toBe(first.y);
  });

  // The path snakes, so consecutive indices are always adjacent tiles: the
  // token steps down a row rather than flying back across the board.
  it('turns back on itself at the end of a row', () => {
    const lastOfRow = tileCenter(COLUMNS - 1);
    const firstOfNext = tileCenter(COLUMNS);

    expect(firstOfNext.x).toBe(lastOfRow.x);
    expect(firstOfNext.y).toBeGreaterThan(lastOfRow.y);
  });

  it('runs the second row right to left', () => {
    expect(tileCenter(COLUMNS + 1).x).toBeLessThan(tileCenter(COLUMNS).x);
  });

  it('centres the board horizontally', () => {
    const left = tileCenter(0).x - TILE_SIZE / 2;
    const right = tileCenter(COLUMNS - 1).x + TILE_SIZE / 2;

    expect(left).toBeCloseTo(WIDTH - right);
  });

  it('keeps every square on the canvas', () => {
    BOARD.forEach((_, index) => {
      const { x, y } = tileCenter(index);

      expect(x - TILE_SIZE / 2).toBeGreaterThanOrEqual(0);
      expect(x + TILE_SIZE / 2).toBeLessThanOrEqual(WIDTH);
      expect(y - TILE_SIZE / 2).toBeGreaterThanOrEqual(0);
      expect(y + TILE_SIZE / 2).toBeLessThanOrEqual(HEIGHT);
    });
  });
});

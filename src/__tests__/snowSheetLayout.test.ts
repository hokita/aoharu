import { describe, expect, it } from 'vitest';

import type { Screen } from '../core/snow/screens';
import { HEIGHT } from '../gameConfig';
import { BUTTON_HEIGHT } from '../ui/sheet/controls';
import { SHEET_FOOT, snowSheetLayout } from '../ui/snowSheetLayout';

const title: Screen = {
  board: false,
  heading: '白銀',
  lines: ['a', 'b', 'c'],
  primary: { label: 'すべる', action: 'start' },
  back: true,
};
const result: Screen = {
  board: false,
  heading: '1,240 m すべった',
  lines: ['ベスト 1,580 m'],
  primary: { label: 'もう一度', action: 'start' },
  text: { label: 'メニューへ', action: 'menu' },
  back: false,
};
const titleWithBest: Screen = { ...title, lines: ['a', 'b', 'c', 'd'] };
const resultWithTricks: Screen = { ...result, lines: ['a', 'b', 'c'] };
const loading: Screen = { board: false, heading: 'よみこみ中…', lines: [], back: true };
const resultWithBoard: Screen = { ...result, board: true, lines: ['a', 'b'] };

describe('snowSheetLayout', () => {
  it('puts the last button just above the foot of the screen', () => {
    expect(snowSheetLayout(title).primaryY).toBe(HEIGHT - SHEET_FOOT - BUTTON_HEIGHT);
    expect(snowSheetLayout(result).textY).toBe(HEIGHT - SHEET_FOOT - BUTTON_HEIGHT);
  });

  it('stacks the primary button above the text button', () => {
    const layout = snowSheetLayout(result);
    expect(layout.primaryY).toBe(HEIGHT - SHEET_FOOT - 2 * BUTTON_HEIGHT - 8);
  });

  it('orders back link, heading, lines and buttons top to bottom inside the sheet', () => {
    const layout = snowSheetLayout(title);
    const ys = [layout.top, layout.backY, layout.headingY, ...layout.lineYs, layout.primaryY];
    expect(ys.every((y) => typeof y === 'number')).toBe(true);
    expect([...ys].sort((a, b) => Number(a) - Number(b))).toEqual(ys);
  });

  it('leaves out the rows a screen does not have', () => {
    expect(snowSheetLayout(result).backY).toBeNull();
    expect(snowSheetLayout(loading)).toMatchObject({ primaryY: null, textY: null, lineYs: [] });
  });

  it('keeps the upper half of the screen for the slope', () => {
    for (const screen of [title, titleWithBest, result, resultWithTricks, loading]) {
      expect(snowSheetLayout(screen).top).toBeGreaterThanOrEqual(HEIGHT / 2);
    }
  });
});

describe('snowSheetLayout with the board', () => {
  it('keeps the sheet top at or below the middle of the screen with 2 lines and the board', () => {
    expect(snowSheetLayout(resultWithBoard).top).toBe(476);
    expect(snowSheetLayout(resultWithBoard).top).toBeGreaterThanOrEqual(HEIGHT / 2);
  });

  it('puts 5 rows 28 px apart between the last line and the first button', () => {
    const layout = snowSheetLayout(resultWithBoard);
    const lastLine = layout.lineYs[layout.lineYs.length - 1];
    expect(layout.boardYs).toHaveLength(5);
    expect(layout.boardYs.map((y) => y - layout.boardYs[0])).toEqual([0, 28, 56, 84, 112]);
    expect(layout.boardYs[0]).toBeGreaterThan(lastLine + 28);
    expect(layout.boardYs[4] + 14).toBeLessThan(Number(layout.primaryY));
  });

  it('has no board rows on a sheet without the board', () => {
    expect([title, result, loading].map((screen) => snowSheetLayout(screen).boardYs)).toEqual([
      [],
      [],
      [],
    ]);
  });
});

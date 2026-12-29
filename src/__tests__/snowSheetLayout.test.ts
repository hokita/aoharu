import { describe, expect, it } from 'vitest';

import type { Screen } from '../core/snow/screens';
import { HEIGHT } from '../gameConfig';
import { BUTTON_HEIGHT } from '../ui/sheet/controls';
import { SHEET_FOOT, snowSheetLayout } from '../ui/snowSheetLayout';

const title: Screen = {
  heading: '白銀',
  lines: ['a', 'b', 'c'],
  primary: { label: 'すべる', action: 'start' },
  back: true,
};
const result: Screen = {
  heading: '1,240 m すべった',
  lines: ['ベスト 1,580 m'],
  primary: { label: 'もう一度', action: 'start' },
  text: { label: 'メニューへ', action: 'menu' },
  back: false,
};
const titleWithBest: Screen = { ...title, lines: ['a', 'b', 'c', 'd'] };
const resultWithTricks: Screen = { ...result, lines: ['a', 'b', 'c'] };
const loading: Screen = { heading: 'よみこみ中…', lines: [], back: true };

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

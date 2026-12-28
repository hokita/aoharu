import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../gameConfig';
import { FRIENDS_LAYOUT } from '../ui/friendsLayout';
import { BUTTON_HEIGHT } from '../ui/sheet/controls';
import { SHEET_INSET } from '../ui/sheet/layout';

const L = FRIENDS_LAYOUT;

describe('FRIENDS_LAYOUT', () => {
  it('opens the glass sheet at y=300, under the title art', () => {
    expect(L.sheetTop).toBe(300);
  });

  it('runs top to bottom without overlaps', () => {
    const steps = [
      L.sheetTop,
      L.backY,
      L.headingY,
      L.codeLabelY,
      L.codeY,
      L.codeHintY,
      L.addLabelY,
      L.input.y,
      L.input.y + L.input.height,
      L.messageY,
      L.list.top,
      L.list.top + L.list.rows * L.list.rowHeight,
      L.footY,
      L.noticeY,
      L.submitY,
      L.submitY + BUTTON_HEIGHT,
    ];

    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
  });

  it('spans the input across the sheet’s inner width', () => {
    expect(L.input.x).toBe(SHEET_INSET);
    expect(L.input.x + L.input.width).toBe(WIDTH - SHEET_INSET);
  });

  it('leaves the same foot gap under ともだちにする as the other sheets', () => {
    expect(HEIGHT - (L.submitY + BUTTON_HEIGHT)).toBe(24);
  });

  it('shows at least three rows, a request and two friends at once', () => {
    expect(L.list.rows).toBeGreaterThanOrEqual(3);
  });
});

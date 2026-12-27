import { describe, expect, it } from 'vitest';
import { MENU_LINE, MENU_LINE_ALPHA, MENU_PANEL } from '../ui/menuStyle';
import { contrast, over, packedToRgb } from './support/contrast';

describe('the menu line', () => {
  it('outlines cards and buttons at 3:1 or better against the card panel', () => {
    const panel = packedToRgb(MENU_PANEL);
    const line = over(packedToRgb(MENU_LINE), MENU_LINE_ALPHA, panel);

    expect(contrast(line, panel)).toBeGreaterThanOrEqual(3);
  });
});

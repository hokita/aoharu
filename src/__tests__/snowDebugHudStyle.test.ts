import { describe, expect, it } from 'vitest';

import { FLOAT_STROKE_CSS } from '../ui/lifeChrome';
import { debugHudStyle } from '../ui/snowHud';

describe('debugHudStyle', () => {
  it('sits on a dark plate so it stays readable over the rider on the title and result screens', () => {
    const style = debugHudStyle();
    expect(style.backgroundColor).toBe(FLOAT_STROKE_CSS);
    expect(style.padding).toEqual({ x: 8, y: 4 });
  });
});

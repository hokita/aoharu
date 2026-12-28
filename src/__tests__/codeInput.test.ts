import { describe, expect, it } from 'vitest';
import { WIDTH } from '../gameConfig';
import { codeInputPlacement } from '../ui/codeInput';
import { TYPE } from '../ui/typeScale';

describe('codeInputPlacement', () => {
  const rect = { x: 24, y: 520, width: 372, height: 48 };

  it('sizes the input in ems of the label size, so the font comes from the type scale', () => {
    const placed = codeInputPlacement({ left: 0, top: 0, width: WIDTH }, rect);

    expect(placed.fontSize).toBe(TYPE.label);
    expect(placed.width).toBe(`${372 / TYPE.label}em`);
    expect(placed.height).toBe(`${48 / TYPE.label}em`);
  });

  it('places it over its spot on a canvas drawn at its own size', () => {
    expect(codeInputPlacement({ left: 0, top: 0, width: WIDTH }, rect).transform).toBe(
      'matrix(1, 0, 0, 1, 24, 520)',
    );
  });

  it('scales and moves it with a canvas that is drawn smaller and offset', () => {
    expect(codeInputPlacement({ left: 10, top: 5, width: WIDTH / 2 }, rect).transform).toBe(
      'matrix(0.5, 0, 0, 0.5, 22, 265)',
    );
  });
});

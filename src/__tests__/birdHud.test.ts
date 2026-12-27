import { describe, expect, it } from 'vitest';
import {
  BIRD_PIPE,
  BIRD_PIPE_LIP,
  BIRD_SKY_BOTTOM,
  BIRD_SKY_TOP,
  birdHudStyle,
} from '../ui/birdHud';
import { floatStrokeWidth } from '../ui/lifeChrome';
import { contrast, hexToRgb, packedToRgb } from './support/contrast';

const BACKDROPS = [BIRD_SKY_TOP, BIRD_SKY_BOTTOM, BIRD_PIPE, BIRD_PIPE_LIP];

describe('birdHudStyle', () => {
  it('outlines the text so it reads at 4.5:1 or better on sky and pipes alike', () => {
    const style = birdHudStyle(28);
    const outline = hexToRgb(style.stroke);

    expect(contrast(hexToRgb(style.color), outline)).toBeGreaterThanOrEqual(4.5);
    for (const backdrop of BACKDROPS) {
      expect(contrast(outline, packedToRgb(backdrop))).toBeGreaterThanOrEqual(3);
    }
  });

  it('sizes the outline like the other floating text', () => {
    expect(birdHudStyle(48)).toMatchObject({
      fontSize: '48px',
      strokeThickness: floatStrokeWidth(48),
    });
  });
});

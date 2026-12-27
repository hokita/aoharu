import { BIRD_TEXT_STYLE } from './birdOverlays';
import { FLOAT_STROKE_CSS, floatStrokeWidth } from './lifeChrome';
import { px, type TypeStep } from './typeScale';

export const BIRD_SKY_TOP = 0x8ed0ff;
export const BIRD_SKY_BOTTOM = 0xd9f0ff;
export const BIRD_PIPE = 0x2e9e4f;
export const BIRD_PIPE_LIP = 0x1f7a3a;

export function birdHudStyle(size: TypeStep) {
  return {
    ...BIRD_TEXT_STYLE,
    fontSize: px(size),
    stroke: FLOAT_STROKE_CSS,
    strokeThickness: floatStrokeWidth(size),
  };
}

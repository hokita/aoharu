import { describe, expect, it } from 'vitest';
import { type BackdropPen, drawBackdrop } from '../ui/lifeBackdrop';
import { sceneryTextStyle } from '../ui/lifeChrome';
import { TYPE } from '../ui/typeScale';
import { contrast, hexToRgb, packedToRgb } from './support/contrast';

const SOLID = 0.5;
const ROOM_STAGE = 0;

function paintedColours(stage: number): number[] {
  const colours = new Set<number>();
  const ignore = () => {};
  const pen: BackdropPen = {
    beginPath: ignore,
    closePath: ignore,
    fillCircle: ignore,
    fillEllipse: ignore,
    fillGradientStyle: (topLeft, topRight, bottomLeft, bottomRight) => {
      for (const colour of [topLeft, topRight, bottomLeft, bottomRight]) colours.add(colour);
    },
    fillPath: ignore,
    fillRect: ignore,
    fillRoundedRect: ignore,
    fillStyle: (colour, alpha) => {
      if (alpha >= SOLID) colours.add(colour);
    },
    fillTriangle: ignore,
    lineStyle: ignore,
    lineTo: ignore,
    moveTo: ignore,
    strokeCircle: ignore,
    strokePath: ignore,
    strokeRect: ignore,
  };
  drawBackdrop({ add: { graphics: () => pen } }, stage);
  return [...colours];
}

describe('text drawn straight on the lobby and room scenery', () => {
  const style = sceneryTextStyle(TYPE.body);

  it('reads at 4.5:1 against every colour the backdrop paints', () => {
    const weak = paintedColours(ROOM_STAGE)
      .map((colour) => ({
        colour: colour.toString(16),
        ratio: contrast(hexToRgb(style.color), packedToRgb(colour)),
      }))
      .filter(({ ratio }) => ratio < 4.5);
    expect(weak).toEqual([]);
  });

  it('is flat ink with no outline', () => {
    expect(style).not.toHaveProperty('stroke');
    expect(style).not.toHaveProperty('strokeThickness');
  });
});

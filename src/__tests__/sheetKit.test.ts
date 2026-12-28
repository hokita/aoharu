import { describe, expect, it, vi } from 'vitest';
import { HEIGHT, WIDTH } from '../gameConfig';
import { buttonChip } from '../ui/sheet/buttonChip';
import { setHitLive } from '../ui/sheet/hit';
import {
  buttonLook,
  rowDividers,
  SHEET_INSET,
  sheetFrame,
  TAB_INSET,
  tabRects,
} from '../ui/sheet/layout';
import { CHEVRON_SIZE, drawChevron, drawDivider, drawSurface } from '../ui/sheet/shapes';
import { PRIMARY, RADIUS, SURFACES } from '../ui/sheet/surface';

function fakePen() {
  return { fillStyle: vi.fn(), fillRoundedRect: vi.fn(), fillRect: vi.fn() };
}

describe('drawSurface', () => {
  it('fills with the surface colour and alpha', () => {
    const pen = fakePen();

    drawSurface(pen, { x: 1, y: 2, width: 30, height: 40 }, 'glass', 'all');

    expect(pen.fillStyle).toHaveBeenCalledWith(SURFACES.glass.fill, SURFACES.glass.alpha);
    expect(pen.fillRoundedRect).toHaveBeenCalledWith(1, 2, 30, 40, {
      tl: RADIUS,
      tr: RADIUS,
      bl: RADIUS,
      br: RADIUS,
    });
  });

  it('squares the bottom corners of a sheet', () => {
    const pen = fakePen();

    drawSurface(pen, { x: 0, y: 0, width: 30, height: 40 }, 'paper', 'top');

    expect(pen.fillRoundedRect).toHaveBeenCalledWith(0, 0, 30, 40, {
      tl: RADIUS,
      tr: RADIUS,
      bl: 0,
      br: 0,
    });
  });
});

describe('drawDivider', () => {
  it('draws a one-pixel rule in the surface line colour', () => {
    const pen = fakePen();

    drawDivider(pen, { left: 24, right: 396, y: 100 }, 'paper');

    expect(pen.fillStyle).toHaveBeenCalledWith(SURFACES.paper.line, SURFACES.paper.lineAlpha);
    expect(pen.fillRect).toHaveBeenCalledWith(24, 100, 372, 1);
  });
});

describe('drawChevron', () => {
  function fakeStroke() {
    return {
      lineStyle: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      strokePath: vi.fn(),
    };
  }

  it('points right for a row that opens something', () => {
    const pen = fakeStroke();

    drawChevron(pen, { x: 100, y: 50 }, 'right', '#d3ddf0');

    expect(pen.lineStyle).toHaveBeenCalledWith(2, 0xd3ddf0, 1);
    expect(pen.moveTo).toHaveBeenCalledWith(100 - CHEVRON_SIZE / 4, 50 - CHEVRON_SIZE / 2);
    expect(pen.lineTo).toHaveBeenNthCalledWith(1, 100 + CHEVRON_SIZE / 4, 50);
    expect(pen.lineTo).toHaveBeenNthCalledWith(2, 100 - CHEVRON_SIZE / 4, 50 + CHEVRON_SIZE / 2);
    expect(pen.strokePath).toHaveBeenCalled();
  });

  it('points left for a back link', () => {
    const pen = fakeStroke();

    drawChevron(pen, { x: 100, y: 50 }, 'left', '#56617a');

    expect(pen.moveTo).toHaveBeenCalledWith(100 + CHEVRON_SIZE / 4, 50 - CHEVRON_SIZE / 2);
    expect(pen.lineTo).toHaveBeenNthCalledWith(1, 100 - CHEVRON_SIZE / 4, 50);
  });
});

describe('sheetFrame', () => {
  it('spans the canvas width and reaches the bottom edge', () => {
    const frame = sheetFrame(420);

    expect(frame.rect).toEqual({ x: 0, y: 420, width: WIDTH, height: HEIGHT - 420 });
  });

  it('insets its content from both sides', () => {
    const frame = sheetFrame(300);

    expect(frame.left).toBe(SHEET_INSET);
    expect(frame.right).toBe(WIDTH - SHEET_INSET);
  });
});

describe('rowDividers', () => {
  it('rules between rows but not after the last one', () => {
    expect(rowDividers(100, [56, 56, 72])).toEqual([156, 212]);
  });

  it('rules nothing for a single row', () => {
    expect(rowDividers(100, [56])).toEqual([]);
  });
});

describe('buttonLook', () => {
  it('fills the primary button with the primary colour', () => {
    expect(buttonLook('primary', 'glass')).toEqual({
      fill: PRIMARY.fill,
      fillAlpha: 1,
      ink: PRIMARY.ink,
      outline: false,
    });
  });

  it('outlines a secondary button over the sheet, labelled in surface ink', () => {
    expect(buttonLook('secondary', 'glass')).toEqual({
      fill: null,
      fillAlpha: 0,
      ink: SURFACES.glass.ink,
      outline: true,
    });
  });

  it('draws a text button as its label alone, in muted ink', () => {
    expect(buttonLook('text', 'glass')).toEqual({
      fill: null,
      fillAlpha: 0,
      ink: SURFACES.glass.mute,
      outline: false,
    });
  });
});

describe('buttonLook for a button that cannot be pressed now', () => {
  it('greys a primary button out with the divider colour, keeping its label in the surface ink', () => {
    for (const surface of ['paper', 'glass'] as const) {
      expect(buttonLook('primary', surface, false)).toEqual({
        fill: SURFACES[surface].line,
        fillAlpha: SURFACES[surface].lineAlpha,
        ink: SURFACES[surface].ink,
        outline: false,
      });
    }
  });

  it('keeps the outline of a secondary button and mutes its label', () => {
    expect(buttonLook('secondary', 'paper', false)).toEqual({
      fill: null,
      fillAlpha: 0,
      ink: SURFACES.paper.mute,
      outline: true,
    });
  });
});

describe('tabRects', () => {
  it('splits the track into equal tabs inset from its edge', () => {
    const rects = tabRects({ left: 24, right: 396, y: 200, height: 40 }, 3);
    const width = (396 - 24 - 2 * TAB_INSET) / 3;

    expect(rects).toHaveLength(3);
    rects.forEach((rect, i) => {
      expect(rect.x).toBeCloseTo(24 + TAB_INSET + i * width);
      expect(rect.width).toBeCloseTo(width);
      expect(rect.y).toBe(200 + TAB_INSET);
      expect(rect.height).toBe(40 - 2 * TAB_INSET);
    });
  });
});

describe('setHitLive', () => {
  function fakeHit() {
    return { setInteractive: vi.fn(), disableInteractive: vi.fn() };
  }

  it('drops input when the control goes dead', () => {
    const hit = fakeHit();

    setHitLive(hit, false);

    expect(hit.disableInteractive).toHaveBeenCalled();
    expect(hit.setInteractive).not.toHaveBeenCalled();
  });

  it('takes input again with a hand cursor when it comes back', () => {
    const hit = fakeHit();

    setHitLive(hit, true);

    expect(hit.setInteractive).toHaveBeenCalledWith({ useHandCursor: true });
  });
});

describe('buttonChip', () => {
  it('fills a primary chip with the primary colour, unstroked', () => {
    expect(buttonChip('primary', 'paper')).toEqual({ fill: PRIMARY.fill, shadow: false });
  });

  it('fills a dead primary chip with the line colour', () => {
    expect(buttonChip('primary', 'paper', false)).toEqual({
      fill: SURFACES.paper.line,
      shadow: false,
    });
  });

  it('draws a secondary chip as the surface with the line as its outline', () => {
    expect(buttonChip('secondary', 'paper')).toEqual({
      fill: SURFACES.paper.fill,
      stroke: SURFACES.paper.line,
      strokeWidth: 1,
      shadow: false,
    });
  });
});

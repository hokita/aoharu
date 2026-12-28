import { HEIGHT, WIDTH } from '../../gameConfig';
import type { Rect } from './shapes';
import { PRIMARY, SURFACES, type SurfaceName } from './surface';

export const SHEET_INSET = 24;

export interface SheetFrame {
  rect: Rect;
  left: number;
  right: number;
}

export function sheetFrame(top: number): SheetFrame {
  return {
    rect: { x: 0, y: top, width: WIDTH, height: HEIGHT - top },
    left: SHEET_INSET,
    right: WIDTH - SHEET_INSET,
  };
}

export function rowDividers(top: number, heights: number[]): number[] {
  const ys: number[] = [];
  let y = top;
  for (const height of heights.slice(0, -1)) {
    y += height;
    ys.push(y);
  }
  return ys;
}

export type ButtonKind = 'primary' | 'secondary' | 'text';

export interface ButtonLook {
  fill: number | null;
  fillAlpha: number;
  ink: string;
  outline: boolean;
}

export function buttonLook(kind: ButtonKind, surface: SurfaceName, live = true): ButtonLook {
  const { ink, mute, line, lineAlpha } = SURFACES[surface];
  if (!live && kind === 'primary')
    return { fill: line, fillAlpha: lineAlpha, ink: mute, outline: false };
  if (!live) return { ...buttonLook(kind, surface), ink: mute };
  if (kind === 'primary')
    return { fill: PRIMARY.fill, fillAlpha: 1, ink: PRIMARY.ink, outline: false };
  if (kind === 'secondary') return { fill: null, fillAlpha: 0, ink, outline: true };
  return { fill: null, fillAlpha: 0, ink: mute, outline: false };
}

export const TAB_INSET = 4;

export function tabRects(
  track: { left: number; right: number; y: number; height: number },
  count: number,
): Rect[] {
  const width = (track.right - track.left - 2 * TAB_INSET) / count;
  return Array.from({ length: count }, (_, i) => ({
    x: track.left + TAB_INSET + i * width,
    y: track.y + TAB_INSET,
    width,
    height: track.height - 2 * TAB_INSET,
  }));
}

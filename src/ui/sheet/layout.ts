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

export function buttonLook(kind: ButtonKind, surface: SurfaceName): ButtonLook {
  const { ink, mute } = SURFACES[surface];
  if (kind === 'primary')
    return { fill: PRIMARY.fill, fillAlpha: 1, ink: PRIMARY.ink, outline: false };
  if (kind === 'secondary') return { fill: null, fillAlpha: 0, ink, outline: true };
  return { fill: null, fillAlpha: 0, ink: mute, outline: false };
}

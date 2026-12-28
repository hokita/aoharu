import { RADIUS, SURFACES, type SurfaceName } from './surface';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Corners = 'all' | 'top';

interface CornerRadii {
  tl: number;
  tr: number;
  bl: number;
  br: number;
}

export interface SurfacePen {
  fillStyle(color: number, alpha: number): unknown;
  fillRoundedRect(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: CornerRadii,
  ): unknown;
  fillRect(x: number, y: number, width: number, height: number): unknown;
}

export function drawSurface(
  pen: SurfacePen,
  rect: Rect,
  name: SurfaceName,
  corners: Corners,
): void {
  const { fill, alpha } = SURFACES[name];
  const bottom = corners === 'all' ? RADIUS : 0;
  pen.fillStyle(fill, alpha);
  pen.fillRoundedRect(rect.x, rect.y, rect.width, rect.height, {
    tl: RADIUS,
    tr: RADIUS,
    bl: bottom,
    br: bottom,
  });
}

export function drawDivider(
  pen: SurfacePen,
  { left, right, y }: { left: number; right: number; y: number },
  name: SurfaceName,
): void {
  const { line, lineAlpha } = SURFACES[name];
  pen.fillStyle(line, lineAlpha);
  pen.fillRect(left, y, right - left, 1);
}

export const CHEVRON_SIZE = 12;
const CHEVRON_STROKE = 2;

export interface StrokePen {
  lineStyle(width: number, color: number, alpha: number): unknown;
  beginPath(): unknown;
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  strokePath(): unknown;
}

export function drawChevron(
  pen: StrokePen,
  { x, y }: { x: number; y: number },
  direction: 'left' | 'right',
  color: string,
): void {
  const reach = direction === 'right' ? CHEVRON_SIZE / 4 : -CHEVRON_SIZE / 4;
  pen.lineStyle(CHEVRON_STROKE, Number.parseInt(color.slice(1), 16), 1);
  pen.beginPath();
  pen.moveTo(x - reach, y - CHEVRON_SIZE / 2);
  pen.lineTo(x + reach, y);
  pen.lineTo(x - reach, y + CHEVRON_SIZE / 2);
  pen.strokePath();
}

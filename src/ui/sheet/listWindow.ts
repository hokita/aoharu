export const DRAG_SLOP = 8;

export interface ListSpec {
  top: number;
  rowHeight: number;
  rows: number;
}

interface PlacedRow {
  index: number;
  top: number;
}

export interface ListWindow {
  rows: PlacedRow[];
  above: number;
  below: number;
}

export function clampScroll(spec: ListSpec, scroll: number, count: number): number {
  return Math.max(0, Math.min(scroll, count - spec.rows));
}

export function windowOf(spec: ListSpec, count: number, scroll: number): ListWindow {
  const first = clampScroll(spec, scroll, count);
  const shown = Math.min(spec.rows, count - first);
  const rows = Array.from({ length: shown }, (_, i) => ({
    index: first + i,
    top: spec.top + i * spec.rowHeight,
  }));
  return { rows, above: first, below: count - first - shown };
}

export function dragScroll(
  spec: ListSpec,
  drag: { scroll: number; fromY: number },
  y: number,
): number {
  const moved = drag.fromY - y;
  if (Math.abs(moved) < DRAG_SLOP) return drag.scroll;
  return drag.scroll + Math.round(moved / spec.rowHeight);
}

export function scrollHint({ above, below }: ListWindow, unit: string): string {
  if (below > 0) return `したに あと ${below}${unit}`;
  return above > 0 ? `うえに ${above}${unit}` : '';
}

export function listLines(
  status: string,
  window: ListWindow,
  unit: string,
): { list: string; foot: string } {
  if (window.rows.length === 0) return { list: status, foot: '' };
  return { list: '', foot: status === '' ? scrollHint(window, unit) : status };
}

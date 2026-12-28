import { HEIGHT } from '../../gameConfig';
import { BUTTON_HEIGHT } from '../sheet/controls';

export const LOBBY_SHEET_TOP = 96;
export const LIST_ROWS = 8;
export const DRAG_SLOP = 8;

const FOOT_GAP = 24;
const BUTTON_GAP = 12;
const ROW_HEIGHT = 56;
const LIST_TOP = 256;
const CODE_Y = HEIGHT - FOOT_GAP - BUTTON_HEIGHT;
const CREATE_Y = CODE_Y - BUTTON_GAP - BUTTON_HEIGHT;

export const LOBBY_LAYOUT = {
  backY: LOBBY_SHEET_TOP + 12,
  headingY: LOBBY_SHEET_TOP + 60,
  tabsY: LOBBY_SHEET_TOP + 104,
  tabsHeight: 44,
  listTop: LIST_TOP,
  rowHeight: ROW_HEIGHT,
  listBottom: LIST_TOP + LIST_ROWS * ROW_HEIGHT,
  hintY: LIST_TOP + LIST_ROWS * ROW_HEIGHT + 16,
  createY: CREATE_Y,
  codeY: CODE_Y,
};

interface PlacedRow {
  index: number;
  top: number;
}

export interface ListWindow {
  rows: PlacedRow[];
  above: number;
  below: number;
}

export function scrollWithin(scroll: number, count: number): number {
  return Math.max(0, Math.min(scroll, count - LIST_ROWS));
}

export function listWindow(count: number, scroll: number): ListWindow {
  const first = scrollWithin(scroll, count);
  const shown = Math.min(LIST_ROWS, count - first);
  const rows = Array.from({ length: shown }, (_, i) => ({
    index: first + i,
    top: LIST_TOP + i * ROW_HEIGHT,
  }));
  return { rows, above: first, below: count - first - shown };
}

export function scrollAfterDrag(drag: { scroll: number; fromY: number }, y: number): number {
  const moved = drag.fromY - y;
  if (Math.abs(moved) < DRAG_SLOP) return drag.scroll;
  return drag.scroll + Math.round(moved / ROW_HEIGHT);
}

function scrollHint({ above, below }: ListWindow): string {
  if (below > 0) return `したに あと ${below}へや`;
  return above > 0 ? `うえに ${above}へや` : '';
}

export function lobbyLines(status: string, window: ListWindow): { list: string; foot: string } {
  if (window.rows.length === 0) return { list: status, foot: '' };
  return { list: '', foot: status === '' ? scrollHint(window) : status };
}

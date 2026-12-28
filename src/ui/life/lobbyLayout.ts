import { HEIGHT } from '../../gameConfig';
import { BUTTON_HEIGHT } from '../sheet/controls';
import {
  clampScroll,
  dragScroll,
  type ListSpec,
  type ListWindow,
  listLines,
  windowOf,
} from '../sheet/listWindow';

export const LOBBY_SHEET_TOP = 96;
export const LIST_ROWS = 8;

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

const LOBBY_LIST: ListSpec = { top: LIST_TOP, rowHeight: ROW_HEIGHT, rows: LIST_ROWS };

export function scrollWithin(scroll: number, count: number): number {
  return clampScroll(LOBBY_LIST, scroll, count);
}

export function listWindow(count: number, scroll: number): ListWindow {
  return windowOf(LOBBY_LIST, count, scroll);
}

export function scrollAfterDrag(drag: { scroll: number; fromY: number }, y: number): number {
  return dragScroll(LOBBY_LIST, drag, y);
}

export function lobbyLines(status: string, window: ListWindow): { list: string; foot: string } {
  return listLines(status, window, 'へや');
}

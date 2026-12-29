import type { Screen } from '../core/snow/screens';
import { HEIGHT } from '../gameConfig';
import { BUTTON_HEIGHT } from './sheet/controls';

export const SHEET_FOOT = 24;
const BUTTON_GAP = 8;
const BACK_ROW = 56;
const TOP_PAD = 28;
const HEADING_HEIGHT = 44;
const LINE_HEIGHT = 28;
const CONTENT_GAP = 24;
const BOARD_ROWS = 5;
const BOARD_ROW_HEIGHT = 28;
const BOARD_GAP = 8;
const BOARD_HEIGHT = BOARD_GAP + BOARD_ROWS * BOARD_ROW_HEIGHT;

export interface SnowSheetLayout {
  top: number;
  backY: number | null;
  headingY: number;
  lineYs: number[];
  boardYs: number[];
  primaryY: number | null;
  textY: number | null;
}

function buttonsHeight(screen: Screen): number {
  const count = Number(screen.primary !== undefined) + Number(screen.text !== undefined);
  return count === 0 ? 0 : count * BUTTON_HEIGHT + (count - 1) * BUTTON_GAP;
}

export function snowSheetLayout(screen: Screen): SnowSheetLayout {
  const head = screen.back ? BACK_ROW : TOP_PAD;
  const linesHeight = HEADING_HEIGHT + screen.lines.length * LINE_HEIGHT;
  const body = linesHeight + (screen.board ? BOARD_HEIGHT : 0) + CONTENT_GAP;
  const top = HEIGHT - SHEET_FOOT - buttonsHeight(screen) - body - head;
  const headingY = top + head;
  const lineYs = screen.lines.map((_, i) => headingY + HEADING_HEIGHT + i * LINE_HEIGHT);
  const firstRowY = headingY + linesHeight + BOARD_GAP + BOARD_ROW_HEIGHT / 2;
  const boardYs = screen.board
    ? Array.from({ length: BOARD_ROWS }, (_, row) => firstRowY + row * BOARD_ROW_HEIGHT)
    : [];
  const buttonsTop = headingY + body;
  const primaryY = screen.primary === undefined ? null : buttonsTop;
  const textY =
    screen.text === undefined
      ? null
      : buttonsTop + (primaryY === null ? 0 : BUTTON_HEIGHT + BUTTON_GAP);
  return {
    top,
    backY: screen.back ? top + 12 : null,
    headingY,
    lineYs,
    boardYs,
    primaryY,
    textY,
  };
}

import { HEIGHT, WIDTH } from '../gameConfig';
import { BUTTON_HEIGHT } from './sheet/controls';
import { SHEET_INSET } from './sheet/layout';

const SHEET_TOP = 300;
const FOOT_GAP = 24;
const LIST_TOP = 604;
const ROW_HEIGHT = 48;
const LIST_ROWS = 3;
const SUBMIT_Y = HEIGHT - FOOT_GAP - BUTTON_HEIGHT;

export const FRIENDS_LAYOUT = {
  sheetTop: SHEET_TOP,
  backY: SHEET_TOP + 12,
  headingY: SHEET_TOP + 60,
  codeLabelY: SHEET_TOP + 112,
  codeY: SHEET_TOP + 134,
  codeHintY: SHEET_TOP + 164,
  addLabelY: SHEET_TOP + 198,
  input: { x: SHEET_INSET, y: SHEET_TOP + 220, width: WIDTH - 2 * SHEET_INSET, height: 48 },
  messageY: SHEET_TOP + 276,
  list: { top: LIST_TOP, rowHeight: ROW_HEIGHT, rows: LIST_ROWS },
  footY: LIST_TOP + LIST_ROWS * ROW_HEIGHT + 8,
  noticeY: SUBMIT_Y - 32,
  submitY: SUBMIT_Y,
};

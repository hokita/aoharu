import { WIDTH } from '../../gameConfig';
import { cssColor } from '../lifeTextures';
import { SHEET_INSET } from '../sheet/layout';

export const CARD_STRESS_WARN_HEX = 0xcc4242;
export const CARD_STRESS_WARN = cssColor(CARD_STRESS_WARN_HEX);

const RIGHT = WIDTH - SHEET_INSET;
const TURN_GAP = 12;
const BUTTON_GAP = 8;

export const TOP_BAR_HEIGHT = 104;
export const TURN_DOT_X = SHEET_INSET + 6;
export const TURN_TEXT_X = SHEET_INSET + 20;
export const TURN_TEXT_Y = 46;
export const STAGE_TEXT_Y = 76;
export const PAUSE_BUTTON_WIDTH = 76;
export const PAUSE_BUTTON_HEIGHT = 40;
export const PAUSE_BUTTON_X = RIGHT - PAUSE_BUTTON_WIDTH / 2;
export const PAUSE_BUTTON_Y = 60;
export const TURN_TEXT_WIDTH = PAUSE_BUTTON_X - PAUSE_BUTTON_WIDTH / 2 - TURN_GAP - TURN_TEXT_X;

export const HUD_SHEET_TOP = 656;
export const STAT_COLUMN_WIDTH = (RIGHT - SHEET_INSET) / 3;
export const STAT_ROW_Y = [690, 734];
export const STATUS_LINK_Y = 774;
export const STATUS_AREA_BOTTOM = 794;

export const HUD_BUTTON_HEIGHT = 52;
export const BUTTON_ROW_Y = 830;
export const SPIN_BUTTON_WIDTH = 160;
export const CARDS_BUTTON_WIDTH = 116;
export const REST_BUTTON_WIDTH = 80;
export const SPIN_BUTTON_X = SHEET_INSET + SPIN_BUTTON_WIDTH / 2;
export const CARDS_BUTTON_X = SHEET_INSET + SPIN_BUTTON_WIDTH + BUTTON_GAP + CARDS_BUTTON_WIDTH / 2;
export const REST_BUTTON_X = RIGHT - REST_BUTTON_WIDTH / 2;

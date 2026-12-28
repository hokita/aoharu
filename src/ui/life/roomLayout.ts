import { SEAT_COUNT } from '@aoharu/life-core';
import { HEIGHT } from '../../gameConfig';
import { BUTTON_HEIGHT } from '../sheet/controls';

export const ROOM_SHEET_TOP = 96;
export const BACK_Y = ROOM_SHEET_TOP + 12;
export const HEADING_Y = ROOM_SHEET_TOP + 60;
export const COUNT_Y = ROOM_SHEET_TOP + 108;
export const SEAT_TOP = ROOM_SHEET_TOP + 136;
export const SEAT_HEIGHT = 64;
export const RESET_Y = HEIGHT - 24 - BUTTON_HEIGHT;
export const START_Y = RESET_Y - 8 - BUTTON_HEIGHT;
export const STATUS_Y = SEAT_TOP + SEAT_COUNT * SEAT_HEIGHT + 40;

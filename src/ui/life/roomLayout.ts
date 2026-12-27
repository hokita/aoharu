import { SEAT_COUNT } from '@aoharu/life-core';
import { HEIGHT } from '../../gameConfig';

export const SEAT_TOP = 268;
export const SEAT_HEIGHT = 66;
export const SEAT_GAP = 16;
export const SEAT_WIDTH = 300;

export const ROOM_BUTTON_WIDTH = 260;
export const START_HEIGHT = 60;
export const RESET_HEIGHT = 52;
export const START_Y = HEIGHT - 244;
export const RESET_Y = HEIGHT - 168;
export const MENU_Y = HEIGHT - 92;

const LAST_SEAT_BOTTOM = SEAT_TOP + (SEAT_COUNT - 1) * (SEAT_HEIGHT + SEAT_GAP) + SEAT_HEIGHT / 2;
const START_TOP = START_Y - START_HEIGHT / 2;
export const STATUS_Y = (LAST_SEAT_BOTTOM + START_TOP) / 2;

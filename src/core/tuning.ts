import { HEIGHT } from '../gameConfig';

export const GRAVITY = 2400;
export const FLAP_VY = -700;
export const MAX_FALL_VY = 1100;

export const PIPE_SPEED = 180;
export const PIPE_GAP = 230;
export const PIPE_SPACING_MIN = 220;
export const PIPE_SPACING_MAX = 340;
export const PIPE_WIDTH = 80;

export const BIRD_WIDTH = 44;
export const BIRD_HEIGHT = 34;
export const BIRD_X = 120;
export const BIRD_START_Y = 360;

export const GROUND_HEIGHT = 90;
export const PLAY_BOTTOM = HEIGHT - GROUND_HEIGHT;

export const GAP_EDGE_MARGIN = 40;
export const GAP_MIN_CENTER = GAP_EDGE_MARGIN + PIPE_GAP / 2;
export const GAP_MAX_CENTER = PLAY_BOTTOM - GAP_EDGE_MARGIN - PIPE_GAP / 2;

export const TILT_UP = -0.35;
export const TILT_DOWN = 1.2;

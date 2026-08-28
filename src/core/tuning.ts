// Every feel-defining number for 青鳥 in one place. Tuning the game is
// edits to this file only.
import { HEIGHT } from '../gameConfig';

/** Downward acceleration, px/s². */
export const GRAVITY = 2400;
/** Vertical velocity set (not added) by a flap, px/s. Negative = up. */
export const FLAP_VY = -700;
/** Terminal fall speed, px/s. */
export const MAX_FALL_VY = 1100;

/** Leftward pipe scroll speed, px/s. */
export const PIPE_SPEED = 180;
/** Vertical opening between a pipe pair's shafts, px. */
export const PIPE_GAP = 230;
/**
 * Horizontal distance between consecutive pipe spawns, px. Each gap is drawn
 * fresh from this range, so the run has a rhythm instead of a metronome. At
 * PIPE_SPEED the clear air between two pipes buys 0.78s (min) to 1.44s (max)
 * of reaction time.
 */
export const PIPE_SPACING_MIN = 220;
export const PIPE_SPACING_MAX = 340;
export const PIPE_WIDTH = 80;

/** Bird collision box and fixed x position. */
export const BIRD_WIDTH = 44;
export const BIRD_HEIGHT = 34;
export const BIRD_X = 120;
export const BIRD_START_Y = 360;

export const GROUND_HEIGHT = 90;
/** Top of the ground strip — the bottom of the playfield. */
export const PLAY_BOTTOM = HEIGHT - GROUND_HEIGHT;

/** A gap center never comes closer than this to the ceiling or ground. */
export const GAP_EDGE_MARGIN = 40;
export const GAP_MIN_CENTER = GAP_EDGE_MARGIN + PIPE_GAP / 2;
export const GAP_MAX_CENTER = PLAY_BOTTOM - GAP_EDGE_MARGIN - PIPE_GAP / 2;

/** Visual tilt range, radians: nose-up right after a flap → nose-down at terminal fall. */
export const TILT_UP = -0.35;
export const TILT_DOWN = 1.2;

// Geometry for the menu's card stack. Pure on purpose: the scene has to place
// cards that change height as their ranking opens, and that arithmetic is
// worth testing without a Phaser canvas in the room.

import { WIDTH } from '../gameConfig';

export const CARD_WIDTH = WIDTH - 60;
export const CARD_SPACING = 24;
/** Gap between the last card and the bottom of the canvas. */
export const CARD_BOTTOM_MARGIN = 112;
/** Floor for the top of the stack once it outgrows the space above it. */
export const MIN_STACK_TOP = 24;

/** Icon, title and tagline. */
export const HEADER_HEIGHT = 100;
/** The 「ランキング ▾」 row that toggles the body below it. */
export const TOGGLE_HEIGHT = 36;
export const COLLAPSED_CARD_HEIGHT = HEADER_HEIGHT + TOGGLE_HEIGHT;

export const RANKING_ROW_HEIGHT = 34;
export const RANKING_ROWS = 5;
const RANKING_PAD_TOP = 12;
const RANKING_PAD_BOTTOM = 8;
/** The board revealed under the toggle row. */
export const RANKING_BODY_HEIGHT =
  RANKING_PAD_TOP + RANKING_ROWS * RANKING_ROW_HEIGHT + RANKING_PAD_BOTTOM;
export const EXPANDED_CARD_HEIGHT = COLLAPSED_CARD_HEIGHT + RANKING_BODY_HEIGHT;

/** Centre of the nth board row, measured from the top of its card. */
export function rankingRowY(index: number): number {
  return (
    COLLAPSED_CARD_HEIGHT + RANKING_PAD_TOP + RANKING_ROW_HEIGHT / 2 + index * RANKING_ROW_HEIGHT
  );
}

/**
 * A card's height.
 *
 * `rankable` is false for a game with no board to show. An unreleased game
 * never submits a score, so there is nothing to reveal below its header and
 * the ranking row is not drawn at all.
 */
export function cardHeight(open: boolean, rankable: boolean): number {
  if (!rankable) return HEADER_HEIGHT;
  return open ? EXPANDED_CARD_HEIGHT : COLLAPSED_CARD_HEIGHT;
}

/**
 * Top edge of each card, in registry order.
 *
 * The stack hangs from the bottom of the canvas rather than from a fixed y so
 * it stays clear of the artwork's wordmark and face as the registry grows —
 * one game sits over the denim, more grow upward. Opening a card's ranking
 * therefore lifts everything above it and leaves the cards below in place.
 */
export function cardTops(heights: number[], canvasHeight: number): number[] {
  if (heights.length === 0) return [];

  const stack = heights.reduce((sum, h) => sum + h, 0) + (heights.length - 1) * CARD_SPACING;
  let y = Math.max(MIN_STACK_TOP, canvasHeight - CARD_BOTTOM_MARGIN - stack);

  return heights.map((height) => {
    const top = y;
    y += height + CARD_SPACING;
    return top;
  });
}

export const SURVEY_BUTTON_WIDTH = 200;
export const SURVEY_BUTTON_HEIGHT = 40;

/**
 * Gap left under the survey button, in Phaser units.
 *
 * Sized for the home indicator, which owns the bottom 34 CSS px of a
 * gesture-navigation iPhone and swallows touches that land in it. Phaser
 * units are not CSS px: `index.html` asks for `viewport-fit=cover` and the
 * FIT canvas is scaled to the viewport, so on a phone whose height drives the
 * fit — the worst case, since that is when the canvas bottom sits exactly on
 * the viewport bottom — one unit is `viewportHeight / 912` of a pixel. At
 * 852pt (iPhone 15) that is 0.93, at 812pt (13 mini) 0.89, so clearing 34 CSS
 * px needs 37-39 units. 48 covers those with room left over, and still leaves
 * a gap below the card stack.
 */
export const SURVEY_BUTTON_CLEARANCE = 48;

/**
 * Centre of the 「イベントをおくる」 button.
 *
 * It lives in the gap `CARD_BOTTOM_MARGIN` already leaves under the stack —
 * the one band of the menu nothing else occupies — and is measured from the
 * bottom edge so it keeps its clearance from the home indicator whatever the
 * canvas height is. Clearance is in Phaser coordinates because the canvas is
 * full-bleed: CSS insets on #app would letterbox the game instead.
 */
export function surveyButtonY(canvasHeight: number): number {
  return canvasHeight - SURVEY_BUTTON_CLEARANCE - SURVEY_BUTTON_HEIGHT / 2;
}

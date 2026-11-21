import { WIDTH } from '../gameConfig';

export const CARD_WIDTH = WIDTH - 60;
export const CARD_SPACING = 24;
export const CARD_BOTTOM_MARGIN = 112;
export const MIN_STACK_TOP = 24;

export const HEADER_HEIGHT = 100;
export const TOGGLE_HEIGHT = 36;
export const COLLAPSED_CARD_HEIGHT = HEADER_HEIGHT + TOGGLE_HEIGHT;

export const RANKING_ROW_HEIGHT = 34;
export const RANKING_ROWS = 5;
const RANKING_PAD_TOP = 12;
const RANKING_PAD_BOTTOM = 8;
export const RANKING_BODY_HEIGHT =
  RANKING_PAD_TOP + RANKING_ROWS * RANKING_ROW_HEIGHT + RANKING_PAD_BOTTOM;
export const EXPANDED_CARD_HEIGHT = COLLAPSED_CARD_HEIGHT + RANKING_BODY_HEIGHT;

export function rankingRowY(index: number): number {
  return (
    COLLAPSED_CARD_HEIGHT + RANKING_PAD_TOP + RANKING_ROW_HEIGHT / 2 + index * RANKING_ROW_HEIGHT
  );
}

export function cardHeight(open: boolean, rankable: boolean): number {
  if (!rankable) return HEADER_HEIGHT;
  return open ? EXPANDED_CARD_HEIGHT : COLLAPSED_CARD_HEIGHT;
}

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

export const SURVEY_BUTTON_CLEARANCE = 48;

export function surveyButtonY(canvasHeight: number): number {
  return canvasHeight - SURVEY_BUTTON_CLEARANCE - SURVEY_BUTTON_HEIGHT / 2;
}

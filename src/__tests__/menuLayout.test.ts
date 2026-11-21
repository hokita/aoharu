import { describe, expect, it } from 'vitest';

import {
  CARD_BOTTOM_MARGIN,
  CARD_SPACING,
  COLLAPSED_CARD_HEIGHT,
  cardHeight,
  cardTops,
  EXPANDED_CARD_HEIGHT,
  HEADER_HEIGHT,
  MIN_STACK_TOP,
  SURVEY_BUTTON_CLEARANCE,
  SURVEY_BUTTON_HEIGHT,
  surveyButtonY,
} from '../ui/menuLayout';

const CANVAS = 932;

function stackBottom(tops: number[], heights: number[]): number {
  return tops[tops.length - 1] + heights[heights.length - 1];
}

describe('cardTops', () => {
  it('hangs a collapsed stack from the bottom margin', () => {
    const heights = [COLLAPSED_CARD_HEIGHT, COLLAPSED_CARD_HEIGHT];

    const tops = cardTops(heights, CANVAS);

    expect(stackBottom(tops, heights)).toBe(CANVAS - CARD_BOTTOM_MARGIN);
    expect(tops[1] - tops[0]).toBe(COLLAPSED_CARD_HEIGHT + CARD_SPACING);
  });

  it('pushes the cards above an expanded one upward, keeping the bottom pinned', () => {
    const collapsed = [COLLAPSED_CARD_HEIGHT, COLLAPSED_CARD_HEIGHT];
    const expanded = [EXPANDED_CARD_HEIGHT, COLLAPSED_CARD_HEIGHT];

    const before = cardTops(collapsed, CANVAS);
    const after = cardTops(expanded, CANVAS);

    expect(before[0] - after[0]).toBe(EXPANDED_CARD_HEIGHT - COLLAPSED_CARD_HEIGHT);
    expect(after[1]).toBe(before[1]);
    expect(stackBottom(after, expanded)).toBe(CANVAS - CARD_BOTTOM_MARGIN);
  });

  it('clamps at the top rather than running off the canvas', () => {
    const heights = [EXPANDED_CARD_HEIGHT, ...Array(5).fill(COLLAPSED_CARD_HEIGHT)];

    const tops = cardTops(heights, CANVAS);

    expect(tops[0]).toBe(MIN_STACK_TOP);
    expect(tops[1] - tops[0]).toBe(EXPANDED_CARD_HEIGHT + CARD_SPACING);
  });

  it('returns nothing for an empty registry', () => {
    expect(cardTops([], CANVAS)).toEqual([]);
  });
});

describe('cardHeight', () => {
  it('is the header alone for a card with no ranking, open or not', () => {
    expect(cardHeight(false, false)).toBe(HEADER_HEIGHT);
    expect(cardHeight(true, false)).toBe(HEADER_HEIGHT);
  });

  it('is unchanged for a rankable card', () => {
    expect(cardHeight(false, true)).toBe(COLLAPSED_CARD_HEIGHT);
    expect(cardHeight(true, true)).toBe(EXPANDED_CARD_HEIGHT);
  });
});

describe('surveyButtonY', () => {
  it('sits below the card stack', () => {
    const bottomOfStack = CANVAS - CARD_BOTTOM_MARGIN;
    expect(surveyButtonY(CANVAS) - SURVEY_BUTTON_HEIGHT / 2).toBeGreaterThan(bottomOfStack);
  });

  it('keeps clear of the bottom edge', () => {
    expect(CANVAS - (surveyButtonY(CANVAS) + SURVEY_BUTTON_HEIGHT / 2)).toBe(
      SURVEY_BUTTON_CLEARANCE,
    );
  });

  it('clears the home indicator on the phones the canvas is sized for', () => {
    for (const viewportHeight of [852, 844, 812, 800]) {
      const scale = viewportHeight / CANVAS;
      const clearedPx = SURVEY_BUTTON_CLEARANCE * scale;
      expect(clearedPx).toBeGreaterThan(34);
    }
  });

  it('tracks the canvas height it is given', () => {
    expect(surveyButtonY(1000) - surveyButtonY(900)).toBe(100);
  });
});

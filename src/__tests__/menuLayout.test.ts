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

/** Where the stack's last card ends. */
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

    // The opened card grew downward from where its own body starts, so its
    // header rides up by exactly the body it revealed; the card below it does
    // not move, because the stack is anchored at the bottom.
    expect(before[0] - after[0]).toBe(EXPANDED_CARD_HEIGHT - COLLAPSED_CARD_HEIGHT);
    expect(after[1]).toBe(before[1]);
    expect(stackBottom(after, expanded)).toBe(CANVAS - CARD_BOTTOM_MARGIN);
  });

  it('clamps at the top rather than running off the canvas', () => {
    // Six cards with one open is far taller than the canvas; the overflow has
    // to eat the bottom margin, never the top of the screen.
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
  // An unreleased game never submits a score, so it has no board to show and
  // no ランキング row to open — its card is the header alone.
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
  // The stack hangs from CARD_BOTTOM_MARGIN above the bottom edge; the button
  // lives in that gap, which is the only space on the menu nothing else uses.
  it('sits below the card stack', () => {
    const bottomOfStack = CANVAS - CARD_BOTTOM_MARGIN;
    expect(surveyButtonY(CANVAS) - SURVEY_BUTTON_HEIGHT / 2).toBeGreaterThan(bottomOfStack);
  });

  // Phaser coordinates, not CSS insets: the canvas is full-bleed, so clearance
  // from the home indicator has to be built into the layout itself.
  it('keeps clear of the bottom edge', () => {
    expect(CANVAS - (surveyButtonY(CANVAS) + SURVEY_BUTTON_HEIGHT / 2)).toBe(
      SURVEY_BUTTON_CLEARANCE,
    );
  });

  // The home indicator owns the bottom 34 CSS px and swallows touches there.
  // A unit is worth `viewportHeight / canvasHeight` px when height drives the
  // FIT — the worst case, since only then does the canvas bottom sit on the
  // viewport bottom — so the reserve has to survive the shortest phone we
  // target.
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

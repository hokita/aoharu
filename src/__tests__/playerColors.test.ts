import { describe, expect, it } from 'vitest';

import { SEAT_COUNT } from '../core/life/room';
import { PLAYER_COLORS, PLAYER_COLORS_CSS, PLAYER_TEXT_CSS } from '../ui/playerColors';

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

/** Hue in degrees, the one thing a fill and its darkened ink must still share. */
function hue([r, g, b]: [number, number, number]): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** WCAG relative luminance. */
function luminance([r, g, b]: [number, number, number]): number {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [chan(r), chan(g), chan(b)];
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

/** WCAG contrast ratio between two colours. */
function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [l1, l2] = [luminance(a), luminance(b)];
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

const WHITE: [number, number, number] = [255, 255, 255];

describe('player colours', () => {
  it('gives every seat a colour', () => {
    expect(PLAYER_COLORS_CSS).toHaveLength(SEAT_COUNT);
    expect(PLAYER_COLORS).toHaveLength(SEAT_COUNT);
  });

  // Phaser wants a number for a fill and a string for text; the two forms
  // describing different colours would split a player's identity in half.
  it('describes the same colours in both forms', () => {
    expect(PLAYER_COLORS.map((value) => `#${value.toString(16).padStart(6, '0')}`)).toEqual(
      PLAYER_COLORS_CSS,
    );
  });

  it('starts with the board accent, so P1 keeps the colour it always had', () => {
    expect(PLAYER_COLORS_CSS[0]).toBe('#ffb347');
    expect(PLAYER_COLORS[0]).toBe(0xffb347);
  });
});

// PLAYER_COLORS_CSS is a fill colour — bright on purpose, for a pawn on
// grass or a chip on cream. Set as text directly on a white overlay panel,
// those same values sit at 1.6–2.3:1, under half of what a name has to be
// for someone to read it. PLAYER_TEXT_CSS is the second table that exists
// for exactly that second job — never a fill.
describe('player text colours', () => {
  it('gives every seat an ink colour too', () => {
    expect(PLAYER_TEXT_CSS).toHaveLength(SEAT_COUNT);
  });

  it('holds a readable line against a white panel — at least 4.5:1, not just 3:1', () => {
    for (const css of PLAYER_TEXT_CSS) {
      expect(contrast(hexToRgb(css), WHITE)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps each seat the same hue as its board colour, only darker', () => {
    PLAYER_TEXT_CSS.forEach((css, seat) => {
      const boardHue = hue(hexToRgb(PLAYER_COLORS_CSS[seat]));
      const inkHue = hue(hexToRgb(css));
      // A few degrees of slack: the search that picked these values holds
      // hue exactly, but a future hand-edit staying "recognisably the same
      // hue" (the brief's own words) is the invariant worth locking in, not
      // floating-point equality.
      expect(Math.abs(inkHue - boardHue)).toBeLessThanOrEqual(3);
    });
  });

  it('keeps all four seats visually distinct from each other, not converged into one dark brown', () => {
    for (let i = 0; i < PLAYER_TEXT_CSS.length; i++) {
      for (let j = i + 1; j < PLAYER_TEXT_CSS.length; j++) {
        const hueDelta = Math.abs(
          hue(hexToRgb(PLAYER_TEXT_CSS[i])) - hue(hexToRgb(PLAYER_TEXT_CSS[j])),
        );
        // Adjacent hues (orange/red) sit 35° apart on the wheel; anything
        // holding most of that gap is still plainly two different colours.
        expect(Math.min(hueDelta, 360 - hueDelta)).toBeGreaterThan(20);
      }
    }
  });
});

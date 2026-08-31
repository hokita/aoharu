import { describe, expect, it } from 'vitest';

import { SEAT_COUNT } from '../core/life/room';
import { PLAYER_COLORS, PLAYER_COLORS_CSS } from '../ui/playerColors';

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

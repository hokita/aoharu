import { describe, expect, it } from 'vitest';

import { TILE_SIZE } from '../ui/lifeLayout';
import {
  badgeTexture,
  CHIP_SIZE,
  chipGradient,
  cssColor,
  ENDPOINT_CHIP_SIZE,
  YOU_RING_ENDPOINT_SCALE,
  YOU_RING_SIZE,
} from '../ui/lifeTextures';

describe('badgeTexture', () => {
  it('keys one badge texture per tier', () => {
    expect(badgeTexture('great')).toBe('life-badge-great');
    expect(badgeTexture('terrible')).toBe('life-badge-terrible');
  });
});

describe('cssColor', () => {
  it('formats a packed colour as a #rrggbb string', () => {
    expect(cssColor(0x0e3b2e)).toBe('#0e3b2e');
  });

  it('zero-pads small colour values', () => {
    expect(cssColor(0x00000f)).toBe('#00000f');
  });
});

describe('chipGradient', () => {
  const base = 0xfbf6ec;
  const channels = (color: number) => [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];

  it('lightens every channel for the top stop', () => {
    const { top } = chipGradient(base);
    const baseChannels = channels(base);
    channels(top).forEach((channel, i) => {
      expect(channel).toBeGreaterThan(baseChannels[i]);
    });
  });

  it('darkens every channel for the bottom stop', () => {
    const { bottom } = chipGradient(base);
    const baseChannels = channels(base);
    channels(bottom).forEach((channel, i) => {
      expect(channel).toBeLessThan(baseChannels[i]);
    });
  });

  it('clamps the top stop at pure white', () => {
    expect(chipGradient(0xffffff).top).toBe(0xffffff);
  });
});

describe('YOU_RING_ENDPOINT_SCALE', () => {
  // スタート and ゴール draw a bigger chip than the 28 squares between them,
  // so a ring at its native size would sit *on* those two rather than round
  // them. The scale exists to keep one gap on all 30 squares — that is what
  // is checked, not the number itself.
  it('keeps the same gap round the bigger endpoint chip', () => {
    const gap = YOU_RING_SIZE - CHIP_SIZE;

    expect(YOU_RING_SIZE * YOU_RING_ENDPOINT_SCALE - ENDPOINT_CHIP_SIZE).toBeCloseTo(gap);
  });

  it('grows the ring rather than shrinking it', () => {
    expect(YOU_RING_ENDPOINT_SCALE).toBeGreaterThan(1);
  });

  // A ring drawn inside its own chip would be invisible under the pawn
  // standing on it; one wider than the gap between squares would ring its
  // neighbours too.
  it('sits outside the chip it hugs, and clear of the next square', () => {
    expect(YOU_RING_SIZE).toBeGreaterThan(CHIP_SIZE);
    expect(YOU_RING_SIZE * YOU_RING_ENDPOINT_SCALE).toBeLessThan(TILE_SIZE * 2);
  });
});

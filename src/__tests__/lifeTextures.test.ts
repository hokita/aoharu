import { describe, expect, it } from 'vitest';

import { badgeTexture, chipGradient, cssColor } from '../ui/lifeTextures';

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
  const base = 0x0e3b2e;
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

import { GOAL_INDEX, STAGE_LENGTH } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { tileCenter } from '../ui/lifeLayout';
import {
  badgeTexture,
  CHIP_SIZE,
  chipGradient,
  cssColor,
  ENDPOINT_CHIP_SIZE,
  ensureRoundedRect,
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

describe('the ring round your own square', () => {
  const ringReach = (index: number) =>
    (YOU_RING_SIZE * (index === 0 || index === GOAL_INDEX ? YOU_RING_ENDPOINT_SCALE : 1)) / 2;
  const chipReach = (index: number) =>
    (index === 0 || index === GOAL_INDEX ? ENDPOINT_CHIP_SIZE : CHIP_SIZE) / 2;

  it('sits outside the chip it hugs, on every square', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      expect(ringReach(index)).toBeGreaterThan(chipReach(index));
    }
  });

  it('stays clear of both neighbouring chips, on every square', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const here = tileCenter(index);
      for (const next of [index - 1, index + 1]) {
        if (next < 0 || next >= STAGE_LENGTH) continue;
        const there = tileCenter(next);
        const between = Math.hypot(there.x - here.x, there.y - here.y);

        expect(ringReach(index) + chipReach(next)).toBeLessThan(between);
      }
    }
  });
});

class RecordingContext {
  readonly calls: string[] = [];
  readonly fills: unknown[] = [];
  fillStyle: string | CanvasGradient | CanvasPattern = '';
  strokeStyle: string | CanvasGradient | CanvasPattern = '';
  lineWidth = 1;
  shadowColor = '';
  shadowBlur = 0;
  shadowOffsetY = 0;
  save() {}
  restore() {}
  beginPath() {}
  moveTo() {}
  arcTo() {}
  closePath() {}
  stroke() {}
  clip() {
    this.calls.push('clip');
  }
  fillRect() {
    this.calls.push('fillRect');
  }
  fill() {
    this.fills.push(this.fillStyle);
  }
  createLinearGradient(): CanvasGradient {
    this.calls.push('gradient');
    return { addColorStop() {} };
  }
}

function drawn(style: Parameters<typeof ensureRoundedRect>[5]) {
  const ctx = new RecordingContext();
  const source = {
    textures: {
      exists: () => false,
      createCanvas: () => ({ getContext: () => ctx, refresh: () => {} }),
    },
  };
  ensureRoundedRect(source, 'chip', 40, 20, 8, style);
  return ctx;
}

describe('ensureRoundedRect', () => {
  it('paints buttons and panels flat: one solid fill, no gradient, no gloss', () => {
    const ctx = drawn({ fill: 0xf7c948, stroke: 0xe0a92b });

    expect(ctx.fills).toEqual([cssColor(0xf7c948)]);
    expect(ctx.calls).toEqual([]);
  });

  it('keeps the relief for board tiles that ask for it', () => {
    const ctx = drawn({ fill: 0x4cb87f, raised: true });

    expect(ctx.calls).toContain('gradient');
  });
});

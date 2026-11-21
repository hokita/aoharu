import { describe, expect, it, vi } from 'vitest';

import { STAGE_NAMES } from '../core/life/board';
import { DIM_ALPHA, drawBackdrop, fitFontSize, popIn, restOverlay } from '../ui/lifeChrome';

function fakeOverlayPiece() {
  return {
    alpha: 1,
    scale: 1,
    setAlpha(alpha: number) {
      this.alpha = alpha;
      return this;
    },
    setScale(scale: number) {
      this.scale = scale;
      return this;
    },
  };
}

function fakeScene() {
  return { tweens: { killTweensOf: vi.fn(), add: vi.fn() } };
}

describe('popIn', () => {
  it('tweens the dim to full object alpha, leaving opacity to the fill', () => {
    const scene = fakeScene();
    const dim = fakeOverlayPiece();
    const inner = fakeOverlayPiece();

    popIn(
      scene as unknown as Parameters<typeof popIn>[0],
      dim as unknown as Parameters<typeof popIn>[1],
      inner as unknown as Parameters<typeof popIn>[2],
    );

    const configs = scene.tweens.add.mock.calls.map(([config]) => config);
    const dimTween = configs.find((config) => config.targets === dim);
    expect(dimTween?.alpha).toEqual({ from: 0, to: 1 });
  });
});

describe('restOverlay', () => {
  it('rests the dim at full object alpha', () => {
    const scene = fakeScene();
    const dim = fakeOverlayPiece();
    const inner = fakeOverlayPiece();
    dim.alpha = 0;

    restOverlay(
      scene as unknown as Parameters<typeof restOverlay>[0],
      dim as unknown as Parameters<typeof restOverlay>[1],
      inner as unknown as Parameters<typeof restOverlay>[2],
    );

    expect(dim.alpha).toBe(1);
    expect(inner.alpha).toBe(1);
    expect(inner.scale).toBe(1);
  });
});

describe('DIM_ALPHA', () => {
  it('is the construction-time fill alpha the scenes share', () => {
    expect(DIM_ALPHA).toBeCloseTo(0.55);
  });
});

describe('fitFontSize', () => {
  const measure = (perPoint: number) => (size: number) => size * perPoint;

  it('keeps the preferred size when the text already fits', () => {
    expect(fitFontSize(measure(10), 300, 20, 12)).toBe(20);
  });

  it('steps down to the largest size that fits', () => {
    expect(fitFontSize(measure(18), 330, 20, 12)).toBe(18);
  });

  it('stops at the floor rather than shrinking without bound', () => {
    expect(fitFontSize(measure(100), 300, 20, 12)).toBe(12);
  });

  it('never returns a size above the preferred one', () => {
    expect(fitFontSize(measure(1), 10_000, 20, 12)).toBe(20);
  });
});

function recordingScene(): { scene: unknown; calls: string[] } {
  const calls: string[] = [];
  const graphics = new Proxy(
    {},
    {
      get:
        () =>
        (...args: unknown[]) => {
          calls.push(args.map((a) => JSON.stringify(a)).join(','));
          return graphics;
        },
    },
  );

  return { scene: { add: { graphics: () => graphics } }, calls };
}

describe('drawBackdrop', () => {
  it('draws a different scene for 高校1年 than for 社会人', () => {
    const school = recordingScene();
    const city = recordingScene();

    drawBackdrop(school.scene as Parameters<typeof drawBackdrop>[0], 0);
    drawBackdrop(city.scene as Parameters<typeof drawBackdrop>[0], 4);

    expect(city.calls).not.toEqual(school.calls);
  });

  it('draws the same picture every time', () => {
    const first = recordingScene();
    const second = recordingScene();

    drawBackdrop(first.scene as Parameters<typeof drawBackdrop>[0], 4);
    drawBackdrop(second.scene as Parameters<typeof drawBackdrop>[0], 4);

    expect(second.calls).toEqual(first.calls);
  });

  it('draws every stage without reaching past the table', () => {
    for (let stage = 0; stage < STAGE_NAMES.length; stage++) {
      const { scene, calls } = recordingScene();

      drawBackdrop(scene as Parameters<typeof drawBackdrop>[0], stage);

      expect(calls.length).toBeGreaterThan(0);
    }
  });
});

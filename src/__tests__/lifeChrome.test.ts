import { describe, expect, it, vi } from 'vitest';

import { DIM_ALPHA, popIn, restOverlay } from '../ui/lifeChrome';

// The dim rectangle carries DIM_ALPHA as its *fill* alpha at construction.
// Phaser multiplies fill alpha by object alpha, so the entrance must drive
// the object alpha to 1 — driving it to DIM_ALPHA too would square the dim
// down to ~0.30 and wash out every overlay.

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

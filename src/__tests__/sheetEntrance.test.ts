import { describe, expect, it, vi } from 'vitest';
import { ENTRANCE_MS, fadeIn } from '../ui/sheet/entrance';

function fakePiece() {
  return {
    alpha: 1,
    setAlpha(alpha: number) {
      this.alpha = alpha;
      return this;
    },
  };
}

describe('fadeIn', () => {
  it('leaves everything at rest with no tween when reduced motion is on', () => {
    const tweens = { add: vi.fn() };
    const piece = fakePiece();

    fadeIn({ tweens }, [piece], { delay: 80 }, () => true);

    expect(tweens.add).not.toHaveBeenCalled();
    expect(piece.alpha).toBe(1);
  });

  it('fades in from transparent otherwise, after the delay', () => {
    const tweens = { add: vi.fn() };
    const piece = fakePiece();

    fadeIn({ tweens }, [piece], { delay: 80 }, () => false);

    expect(piece.alpha).toBe(0);
    expect(tweens.add).toHaveBeenCalledWith(
      expect.objectContaining({ targets: [piece], alpha: 1, duration: ENTRANCE_MS, delay: 80 }),
    );
  });
});

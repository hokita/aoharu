import { describe, expect, it, vi } from 'vitest';
import {
  BUTTON_LABEL_CSS,
  BUTTON_STYLE,
  DIM_ALPHA,
  fitFontSize,
  popIn,
  restOverlay,
  setButtonLive,
} from '../ui/lifeChrome';
import { contrast, hexToRgb, packedToRgb } from './support/contrast';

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

    popIn(scene, dim, inner);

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

    restOverlay(scene, dim, inner);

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

function fakeButton() {
  const image = {
    texture: '',
    interactive: false,
    setTexture(key: string) {
      this.texture = key;
      return this;
    },
    setInteractive() {
      this.interactive = true;
      return this;
    },
    disableInteractive() {
      this.interactive = false;
      return this;
    },
  };
  const label = {
    color: '',
    setColor(color: string) {
      this.color = color;
      return this;
    },
  };
  return { image, label };
}

const textureScene = { textures: { exists: () => true, createCanvas: () => null } };

describe('setButtonLive', () => {
  it('draws a live button in its own variant and takes taps', () => {
    const button = fakeButton();

    setButtonLive(textureScene, button, { variant: 'primary', width: 260, height: 60 }, true);

    expect(button.image.texture).toBe('life-btn-primary-260x60');
    expect(button.label.color).toBe(BUTTON_LABEL_CSS.primary);
    expect(button.image.interactive).toBe(true);
  });

  it('draws a dead button in the disabled look and ignores taps', () => {
    const button = fakeButton();
    button.image.interactive = true;

    setButtonLive(textureScene, button, { variant: 'ghost', width: 260, height: 52 }, false);

    expect(button.image.texture).toBe('life-btn-disabled-260x52');
    expect(button.label.color).toBe(BUTTON_LABEL_CSS.disabled);
    expect(button.image.interactive).toBe(false);
  });
});

describe('disabled button label', () => {
  it('stays readable on the disabled plate', () => {
    const plate = packedToRgb(BUTTON_STYLE.disabled.fill);
    expect(contrast(hexToRgb(BUTTON_LABEL_CSS.disabled), plate)).toBeGreaterThanOrEqual(4.5);
  });
});

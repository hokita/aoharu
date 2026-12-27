import { describe, expect, it, vi } from 'vitest';

import { HEIGHT, WIDTH } from '../gameConfig';
import { holdSplash, SPLASH_DEPTH, SPLASH_HOLD, splashText } from '../ui/life/splash';
import { FakeSprite, fakeFxScene } from './support/fakeFxScene';

function setup(fadeDelay = 0) {
  const fx = fakeFxScene();
  const target = new FakeSprite().setAlpha(0);
  const end = { cut: vi.fn(), held: vi.fn(), faded: vi.fn() };
  let halted = false;
  const halt = () => {
    halted = true;
  };
  holdSplash(fx.scene, target, () => halted, end, fadeDelay);
  const popIn = () => {
    const tween = fx.tweens[0];
    tween.removed = true;
    tween.config.onComplete?.();
  };
  return { fx, target, end, halt, popIn };
}

describe('holdSplash', () => {
  it('pops in, holds, fades out, then reports a clean beat', () => {
    const { fx, target, end, popIn } = setup();

    popIn();
    fx.advance(SPLASH_HOLD);
    fx.finishTweens();

    expect(end.faded).toHaveBeenCalledTimes(1);
    expect(end.cut).not.toHaveBeenCalled();
    expect(target.destroyed).toBe(true);
  });

  it('cuts the fade-out when the board halted during the hold', () => {
    const { fx, target, end, halt, popIn } = setup();

    popIn();
    halt();
    fx.advance(SPLASH_HOLD);

    expect(end.cut).toHaveBeenCalledTimes(1);
    expect(end.held).not.toHaveBeenCalled();
    expect(end.faded).not.toHaveBeenCalled();
    expect(target.destroyed).toBe(true);
    expect(fx.tweens).toHaveLength(1);
  });

  it('runs the held hook before the fade-out starts, and delays the fade by fadeDelay', () => {
    const { fx, end, popIn } = setup(500);

    popIn();
    fx.advance(SPLASH_HOLD);

    expect(end.held).toHaveBeenCalledTimes(1);
    expect(fx.tweens[1].config).toMatchObject({ alpha: 0, duration: 300, delay: 500 });
  });

  it('lets a halt during the fade-out still finish the fade', () => {
    const { fx, end, halt, popIn } = setup();

    popIn();
    fx.advance(SPLASH_HOLD);
    halt();
    fx.finishTweens();

    expect(end.faded).toHaveBeenCalledTimes(1);
  });
});

describe('splashText', () => {
  it('centres a hidden text above the middle of the screen, over the board', () => {
    const fx = fakeFxScene();

    const text = splashText(fx.scene, 'きゅうりょう', { size: 28, depth: SPLASH_DEPTH });

    expect(text).toMatchObject({ x: WIDTH / 2, y: HEIGHT / 2 - 60, alpha: 0, depth: 19 });
    expect(fx.texts).toEqual([text]);
  });
});

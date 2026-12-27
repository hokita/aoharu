import { describe, expect, it, vi } from 'vitest';

import { DIE_LAND, THROW, TICK } from '../audio/lifeSfx';
import {
  DIE_SCALE,
  DIE_SHADOW_ALPHA,
  DIE_Y,
  LifeDie,
  PRE_THROW_TUMBLE,
  THROW_HOLD,
  TUMBLE_TICK,
} from '../ui/life/die';
import { dieIcon } from '../ui/lifeTheme';
import { type FakeSprite, fakeFxScene } from './support/fakeFxScene';

function setup() {
  const fx = fakeFxScene();
  const cue = vi.fn();
  const die = new LifeDie(fx.scene, cue);
  return { fx, cue, die };
}

function atRest(sprite: FakeSprite): object {
  return {
    visible: sprite.visible,
    alpha: sprite.alpha,
    rotation: sprite.rotation,
    y: sprite.y,
    scale: sprite.scale,
  };
}

describe('createDie', () => {
  it('starts hidden', () => {
    expect(setup().die.visible).toBe(false);
  });

  it('pops the die in from a third of its size', () => {
    const { fx, die } = setup();

    die.show();

    expect(die.visible).toBe(true);
    expect(die.sprite.scale).toBeCloseTo(DIE_SCALE * 0.3);
    fx.finishTweens();
    expect(die.sprite.scale).toBe(DIE_SCALE);
    expect(die.shadow).toMatchObject({ visible: true, alpha: DIE_SHADOW_ALPHA, scale: 1 });
  });

  it('does not pop in again while already up', () => {
    const { fx, die } = setup();
    die.show();
    fx.finishTweens();

    die.show();

    expect(fx.liveTweens()).toBe(0);
  });

  it('hides at rest, with its tweens killed mid-flight', () => {
    const { fx, die } = setup();
    die.show();
    die.sprite
      .setRotation(0.4)
      .setAlpha(0.2)
      .setY(DIE_Y - 50);

    die.hide();

    expect(fx.liveTweens()).toBe(0);
    expect(atRest(die.sprite)).toEqual({
      visible: false,
      alpha: 1,
      rotation: 0,
      y: DIE_Y,
      scale: DIE_SCALE,
    });
    expect(die.shadow).toMatchObject({ visible: false, alpha: DIE_SHADOW_ALPHA, scale: 1 });
  });

  it('flips faces with a tick while tumbling, until stopped', () => {
    const { fx, cue, die } = setup();

    die.startTumble();
    fx.advance(TUMBLE_TICK * 3);
    die.stopTumble();
    fx.advance(TUMBLE_TICK * 3);

    expect(cue.mock.calls.filter(([tones]) => tones === TICK)).toHaveLength(3);
  });

  it('throws from a hidden die after a short tumble and lands on the roll', () => {
    const { fx, cue, die } = setup();
    const done = vi.fn();

    die.throw(4, { landed: vi.fn(), done });
    expect(die.visible).toBe(true);
    fx.advance(PRE_THROW_TUMBLE - 1);
    expect(cue).not.toHaveBeenCalledWith(THROW);

    fx.advance(1);
    expect(cue).toHaveBeenCalledWith(THROW);
    expect(die.sprite.texture).toBe(dieIcon(4));

    fx.finishTweens();
    expect(cue).toHaveBeenCalledWith(DIE_LAND);
    expect(done).not.toHaveBeenCalled();

    fx.advance(THROW_HOLD);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('reports the impact as the die lands, before the hold ends', () => {
    const { fx, die } = setup();
    const landed = vi.fn();
    const done = vi.fn();

    die.throw(3, { landed, done });
    fx.advance(PRE_THROW_TUMBLE);
    expect(landed).not.toHaveBeenCalled();

    fx.finishTweens();
    expect(landed).toHaveBeenCalledTimes(1);
    expect(done).not.toHaveBeenCalled();
  });

  it('throws a die already tumbling in hand straight away', () => {
    const { fx, cue, die } = setup();
    die.show();
    die.startTumble();

    die.throw(2, { landed: vi.fn(), done: vi.fn() });
    fx.advance(0);

    expect(cue).toHaveBeenCalledWith(THROW);
    fx.advance(TUMBLE_TICK * 3);
    expect(cue.mock.calls.filter(([tones]) => tones === TICK)).toHaveLength(0);
  });

  it('ends a throw hidden and at rest once the fade finishes', () => {
    const { fx, die } = setup();

    die.throw(6, { landed: vi.fn(), done: vi.fn() });
    fx.advance(PRE_THROW_TUMBLE);
    fx.finishTweens();
    fx.advance(THROW_HOLD);
    fx.finishTweens();

    expect(atRest(die.sprite)).toEqual({
      visible: false,
      alpha: 1,
      rotation: 0,
      y: DIE_Y,
      scale: DIE_SCALE,
    });
  });
});

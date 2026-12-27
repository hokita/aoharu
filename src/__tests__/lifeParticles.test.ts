import { describe, expect, it, vi } from 'vitest';

import {
  CONFETTI_HOLD,
  confettiEmitter,
  createCelebration,
  liveParticleCount,
  puffBurst,
  starBurst,
} from '../ui/life/particles';
import { CONFETTI_TEXTURE, SPARK_TEXTURE, STAR_TEXTURE } from '../ui/lifeTextures';
import { fakeFxScene } from './support/fakeFxScene';

function particleScene() {
  return { add: { particles: vi.fn((..._args: unknown[]) => ({ id: 'emitter' })) } };
}

describe('emitter factories', () => {
  it('builds idle emitters with their textures where they are placed', () => {
    const scene = particleScene();

    starBurst(scene, 0, -116);
    puffBurst(scene, 0, -116);
    confettiEmitter(scene, 0, -240);

    expect(scene.add.particles.mock.calls.map(([x, y, texture]) => [x, y, texture])).toEqual([
      [0, -116, STAR_TEXTURE],
      [0, -116, SPARK_TEXTURE],
      [0, -240, CONFETTI_TEXTURE],
    ]);
    expect(scene.add.particles.mock.calls.map(([, , , config]) => config)).toEqual([
      expect.objectContaining({ emitting: false }),
      expect.objectContaining({ emitting: false }),
      expect.objectContaining({ emitting: false }),
    ]);
  });

  it('returns what the scene built', () => {
    expect(starBurst(particleScene(), 0, 0)).toEqual({ id: 'emitter' });
  });
});

function setup() {
  const fx = fakeFxScene();
  const emitter = { start: vi.fn(), stop: vi.fn(), explode: vi.fn() };
  const celebration = createCelebration(fx.scene.time, emitter);
  return { fx, emitter, celebration };
}

describe('createCelebration', () => {
  it('rains confetti for a while, then stops', () => {
    const { fx, emitter, celebration } = setup();

    celebration.celebrate();
    expect(emitter.start).toHaveBeenCalledTimes(1);
    fx.advance(CONFETTI_HOLD - 1);
    expect(emitter.stop).not.toHaveBeenCalled();
    fx.advance(1);

    expect(emitter.stop).toHaveBeenCalledTimes(1);
  });

  it('restarts the hold on a second celebration', () => {
    const { fx, emitter, celebration } = setup();
    celebration.celebrate();
    fx.advance(CONFETTI_HOLD / 2);

    celebration.celebrate();
    fx.advance(CONFETTI_HOLD / 2);
    expect(emitter.stop).not.toHaveBeenCalled();
    fx.advance(CONFETTI_HOLD / 2);

    expect(emitter.stop).toHaveBeenCalledTimes(1);
  });

  it('stops at once and drops the pending stop', () => {
    const { fx, emitter, celebration } = setup();
    celebration.celebrate();

    celebration.stop();
    fx.advance(CONFETTI_HOLD);

    expect(emitter.stop).toHaveBeenCalledTimes(1);
  });

  it('pops a short burst without raining', () => {
    const { emitter, celebration } = setup();

    celebration.pop(8);

    expect(emitter.explode).toHaveBeenCalledWith(8);
    expect(emitter.start).not.toHaveBeenCalled();
  });
});

describe('liveParticleCount', () => {
  const emitter = (alive: number) => ({ getAliveParticleCount: () => alive });

  it('adds up every emitter on the display list, including those inside containers', () => {
    const objects = [emitter(30), { list: [emitter(12), { list: [emitter(5)] }] }, { x: 1 }];
    expect(liveParticleCount(objects)).toBe(47);
  });

  it('counts nothing on an empty scene', () => {
    expect(liveParticleCount([])).toBe(0);
  });
});

import type Phaser from 'phaser';

import { WIDTH } from '../../gameConfig';
import { CONFETTI_TEXTURE, PETAL_TEXTURE, SPARK_TEXTURE, STAR_TEXTURE } from '../lifeTextures';
import type { FxTime, Removable } from './fxScene';

export const CONFETTI_HOLD = 1600;
const CONFETTI_MAX_ALIVE = 90;
const AMBIENT_MAX_ALIVE = 14;
const AMBIENT_TOP = -12;

type EmitterConfig = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

interface ParticleScene<E> {
  add: { particles(x: number, y: number, texture: string, config: EmitterConfig): E };
}

export function starBurst<E>(scene: ParticleScene<E>, x: number, y: number): E {
  return scene.add.particles(x, y, STAR_TEXTURE, {
    speed: { min: 70, max: 240 },
    angle: { min: 0, max: 360 },
    scale: { start: 1, end: 0 },
    lifespan: 700,
    gravityY: 140,
    emitting: false,
  });
}

export function puffBurst<E>(scene: ParticleScene<E>, x: number, y: number): E {
  return scene.add.particles(x, y, SPARK_TEXTURE, {
    speed: { min: 30, max: 120 },
    angle: { min: 0, max: 360 },
    scale: { start: 1.8, end: 0 },
    alpha: { start: 0.8, end: 0 },
    tint: 0x5a4a5e,
    lifespan: 650,
    emitting: false,
  });
}

export function confettiEmitter<E>(scene: ParticleScene<E>, x: number, y: number): E {
  return scene.add.particles(x, y, CONFETTI_TEXTURE, {
    x: { min: -160, max: 160 },
    speedY: { min: 120, max: 240 },
    speedX: { min: -40, max: 40 },
    rotate: { min: 0, max: 360 },
    tint: [0xffb347, 0x7ddf8f, 0x8fc7ff, 0xff8a8a],
    scale: { min: 0.7, max: 1.2 },
    lifespan: 2200,
    quantity: 2,
    maxAliveParticles: CONFETTI_MAX_ALIVE,
    emitting: false,
  });
}

export function ambientEmitter<E>(scene: ParticleScene<E>): E {
  return scene.add.particles(0, AMBIENT_TOP, PETAL_TEXTURE, {
    x: { min: 0, max: WIDTH },
    speedY: { min: 28, max: 52 },
    speedX: { min: -18, max: 18 },
    rotate: { start: 0, end: 360 },
    scale: { min: 0.7, max: 1.1 },
    alpha: 0.85,
    lifespan: 14000,
    frequency: 900,
    maxAliveParticles: AMBIENT_MAX_ALIVE,
    emitting: false,
  });
}

interface Emitter {
  start(): unknown;
  stop(): unknown;
  explode(count: number): unknown;
}

export interface Celebration {
  celebrate(): void;
  pop(count: number): void;
  stop(): void;
}

export function createCelebration(
  time: Pick<FxTime, 'delayedCall'>,
  emitter: Emitter,
): Celebration {
  let pendingStop: Removable | null = null;

  return {
    celebrate() {
      emitter.start();
      pendingStop?.remove();
      pendingStop = time.delayedCall(CONFETTI_HOLD, () => {
        emitter.stop();
        pendingStop = null;
      });
    },
    pop(count) {
      emitter.explode(count);
    },
    stop() {
      pendingStop?.remove();
      pendingStop = null;
      emitter.stop();
    },
  };
}

interface CountedEmitter {
  getAliveParticleCount(): number;
}

function isEmitter(object: object): object is CountedEmitter {
  return 'getAliveParticleCount' in object && typeof object.getAliveParticleCount === 'function';
}

function childrenOf(object: object): readonly unknown[] {
  return 'list' in object && Array.isArray(object.list) ? object.list : [];
}

export function liveParticleCount(objects: readonly unknown[]): number {
  let alive = 0;
  for (const object of objects) {
    if (typeof object !== 'object' || object === null) continue;
    if (isEmitter(object)) alive += object.getAliveParticleCount();
    alive += liveParticleCount(childrenOf(object));
  }
  return alive;
}

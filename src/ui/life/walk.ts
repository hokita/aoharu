import { type Point, tokenCenter } from '../lifeLayout';
import type { FxTweens } from './fxScene';

const HOP_DURATION = 120;
const HOP_LIFT = 14;

export interface WalkStep extends Point {
  at: number;
}

export interface WalkHooks {
  hop(): void;
  reached(at: number): void;
  land(): void;
}

export interface Walker {
  x: number;
  y: number;
  setPosition(x: number, y: number): this;
  setScale(scale: number): this;
}

export function walkPath(from: number, to: number, seat: number): WalkStep[] {
  const steps: WalkStep[] = [];
  for (let at = from + 1; at <= to; at++) steps.push({ at, ...tokenCenter(at, seat) });
  return steps;
}

interface WalkScene {
  tweens: FxTweens;
}

export function walkToken(
  scene: WalkScene,
  token: Walker,
  path: WalkStep[],
  hooks: WalkHooks,
  done: () => void,
): void {
  if (path.length === 0) {
    done();
    return;
  }
  hop(scene, token, path, 0, hooks, done);
}

function hop(
  scene: WalkScene,
  token: Walker,
  path: WalkStep[],
  index: number,
  hooks: WalkHooks,
  done: () => void,
): void {
  const end = path[index];
  hooks.hop();
  const start = { x: token.x, y: token.y };
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: HOP_DURATION,
    ease: 'Sine.easeInOut',
    onUpdate: (tween) => {
      const t = tween.getValue() ?? 1;
      token.x = start.x + (end.x - start.x) * t;
      token.y = start.y + (end.y - start.y) * t - Math.sin(Math.PI * t) * HOP_LIFT;
    },
    onComplete: () => {
      hooks.reached(end.at);
      if (index < path.length - 1) hop(scene, token, path, index + 1, hooks, done);
      else land(scene, token, end, hooks, done);
    },
  });
}

function land(
  scene: WalkScene,
  token: Walker,
  end: Point,
  hooks: WalkHooks,
  done: () => void,
): void {
  hooks.land();
  token.setPosition(end.x, end.y);
  scene.tweens.add({
    targets: token,
    scaleX: 1.15,
    scaleY: 0.82,
    duration: 60,
    yoyo: true,
    ease: 'Sine.easeInOut',
    onComplete: () => {
      token.setScale(1);
      done();
    },
  });
}

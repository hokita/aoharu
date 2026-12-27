import type { CounterConfig, TweenConfig } from '../../ui/life/fxScene';

const TWEEN_KEYS = new Set([
  'targets',
  'duration',
  'ease',
  'yoyo',
  'repeat',
  'delay',
  'onComplete',
  'onUpdate',
]);

export class FakeSprite {
  x: number;
  y: number;
  alpha = 1;
  scale = 1;
  scaleX = 1;
  scaleY = 1;
  rotation = 0;
  angle = 0;
  visible = true;
  depth = 0;
  texture: string;
  destroyed = false;
  children: unknown[] = [];

  constructor(x = 0, y = 0, texture = '') {
    this.x = x;
    this.y = y;
    this.texture = texture;
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    return this;
  }
  setAlpha(alpha: number) {
    this.alpha = alpha;
    return this;
  }
  setScale(scale: number) {
    this.scale = scale;
    this.scaleX = scale;
    this.scaleY = scale;
    return this;
  }
  setY(y: number) {
    this.y = y;
    return this;
  }
  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }
  setRotation(rotation: number) {
    this.rotation = rotation;
    return this;
  }
  setAngle(angle: number) {
    this.angle = angle;
    return this;
  }
  setTexture(texture: string) {
    this.texture = texture;
    return this;
  }
  setDepth(depth: number) {
    this.depth = depth;
    return this;
  }
  setOrigin() {
    return this;
  }
  add(child: unknown) {
    this.children.push(child);
    return this;
  }
  destroy() {
    this.destroyed = true;
  }
}

interface LiveTween {
  config: TweenConfig;
  removed: boolean;
  remove(): void;
}

interface LiveCounter {
  config: CounterConfig;
  removed: boolean;
  remove(): void;
}

interface Timer {
  at: number;
  run: () => void;
  every: number | null;
  removed: boolean;
  remove(): void;
}

function targetsOf(targets: unknown): unknown[] {
  return Array.isArray(targets) ? targets : [targets];
}

function endValue(value: unknown): number | null {
  if (typeof value === 'number') return value;
  if (value !== null && typeof value === 'object' && 'to' in value) {
    const { to } = value;
    return typeof to === 'number' ? to : null;
  }
  return null;
}

function settle(target: unknown, config: TweenConfig): void {
  if (!(target instanceof FakeSprite)) return;
  for (const [key, value] of Object.entries(config)) {
    if (TWEEN_KEYS.has(key) || config.yoyo === true) continue;
    const end = endValue(value);
    if (end === null) continue;
    if (key === 'scale') target.setScale(end);
    else Reflect.set(target, key, end);
  }
}

function removable<T extends { removed: boolean }>(item: T): T & { remove(): void } {
  return Object.assign(item, {
    remove() {
      item.removed = true;
    },
  });
}

function fakeTweens() {
  const tweens: LiveTween[] = [];
  const counters: LiveCounter[] = [];
  const manager = {
    add(config: TweenConfig) {
      const tween = removable({ config, removed: false });
      tweens.push(tween);
      return tween;
    },
    addCounter(config: CounterConfig) {
      const counter = removable({ config, removed: false });
      counters.push(counter);
      return counter;
    },
    killTweensOf(targets: unknown) {
      const killed = targetsOf(targets);
      for (const tween of tweens) {
        if (targetsOf(tween.config.targets).some((target) => killed.includes(target))) {
          tween.removed = true;
        }
      }
    },
  };
  return { manager, tweens, counters };
}

function finishNext(tweens: LiveTween[], counters: LiveCounter[]): boolean {
  const counter = counters.find((live) => !live.removed);
  if (counter !== undefined) {
    counter.removed = true;
    counter.config.onUpdate({ getValue: () => 1 });
    counter.config.onComplete?.();
    return true;
  }
  const tween = tweens.find((live) => !live.removed);
  if (tween === undefined) return false;
  tween.removed = true;
  for (const target of targetsOf(tween.config.targets)) settle(target, tween.config);
  tween.config.onComplete?.();
  return true;
}

function fakeTime() {
  let now = 0;
  const timers: Timer[] = [];
  const clock = {
    get now() {
      return now;
    },
    delayedCall(delay: number, run: () => void) {
      const timer = removable({ at: now + delay, run, every: null, removed: false });
      timers.push(timer);
      return timer;
    },
    addEvent({ delay, loop, callback }: { delay: number; loop: boolean; callback: () => void }) {
      const every = loop ? delay : null;
      const timer = removable({ at: now + delay, run: callback, every, removed: false });
      timers.push(timer);
      return timer;
    },
  };
  const advance = (ms: number): void => {
    const until = now + ms;
    for (;;) {
      const due = timers
        .filter((timer) => !timer.removed && timer.at <= until)
        .sort((a, b) => a.at - b.at)[0];
      if (due === undefined) break;
      now = due.at;
      if (due.every === null) due.removed = true;
      else due.at += due.every;
      due.run();
    }
    now = until;
  };
  return { clock, timers, advance };
}

export function fakeFxScene() {
  const { manager, tweens, counters } = fakeTweens();
  const { clock, timers, advance } = fakeTime();
  const texts: FakeSprite[] = [];
  const add = {
    image: (x: number, y: number, texture: string) => new FakeSprite(x, y, texture),
    ellipse: (x: number, y: number) => new FakeSprite(x, y),
    text: (x: number, y: number, text: string) => {
      const sprite = new FakeSprite(x, y, text);
      texts.push(sprite);
      return sprite;
    },
  };

  return {
    scene: { add, tweens: manager, time: clock },
    tweens,
    counters,
    timers,
    texts,
    advance,
    finishTweens: () => {
      while (finishNext(tweens, counters));
    },
    liveTweens: () => tweens.filter((tween) => !tween.removed).length,
  };
}

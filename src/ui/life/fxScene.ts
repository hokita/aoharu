export interface Removable {
  remove(): unknown;
}

export interface TweenConfig {
  targets: unknown;
  duration?: number;
  ease?: string;
  yoyo?: boolean;
  onComplete?: () => void;
  [property: string]: unknown;
}

export interface CounterConfig {
  from: number;
  to: number;
  duration: number;
  ease?: string;
  onUpdate(tween: { getValue(): number | null }): void;
  onComplete?: () => void;
}

export interface FxTweens {
  add(config: TweenConfig): Removable;
  addCounter(config: CounterConfig): Removable;
  killTweensOf(target: unknown): unknown;
}

export interface FxTime {
  readonly now: number;
  delayedCall(delay: number, callback: () => void): Removable;
  addEvent(config: { delay: number; loop: boolean; callback: () => void }): Removable;
}

export interface FxShape {
  readonly visible: boolean;
  setVisible(visible: boolean): this;
  setAlpha(alpha: number): this;
  setScale(scale: number): this;
  setDepth(depth: number): this;
}

export interface FxSprite extends FxShape {
  setY(y: number): this;
  setRotation(rotation: number): this;
  setTexture(texture: string): this;
}

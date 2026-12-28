import type Phaser from 'phaser';

import type { FxTweens } from './life/fxScene';
import { type ChipTextures, cssColor, ensureRoundedRect } from './lifeTextures';
import { px, type TypeStep } from './typeScale';

export type OverlayTweens = Pick<FxTweens, 'add' | 'killTweensOf'>;

export const DAY_INK = 0x22406b;
export const DAY_INK_CSS = cssColor(DAY_INK);

const DIM_INK = 0x62718a;
export const DIM_INK_CSS = cssColor(DIM_INK);

const FLOAT_STROKE = 0x06121f;
export const FLOAT_STROKE_CSS = cssColor(FLOAT_STROKE);

export function floatStrokeWidth(fontSize: number): number {
  return Math.max(2, Math.round(fontSize * 0.11));
}

export const DIM_FLOAT_CSS = '#7f93b3';

const SCENERY_INK_CSS = cssColor(0x1a3357);

export function sceneryTextStyle(size: TypeStep) {
  return {
    fontFamily: '"Zen Maru Gothic", sans-serif',
    fontSize: px(size),
    color: SCENERY_INK_CSS,
  };
}

export const ACCENT = 0xffb347;
export const ACCENT_CSS = cssColor(ACCENT);

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };

export type ButtonVariant = 'primary' | 'ghost' | 'rest' | 'disabled';

export const BUTTON_STYLE: Record<ButtonVariant, Parameters<typeof ensureRoundedRect>[5]> = {
  primary: { fill: 0xf7c948, stroke: 0xe0a92b },
  ghost: { fill: 0xffffff, stroke: 0xb8d9f7 },
  rest: { fill: 0xffffff, stroke: 0xcfe8bd },
  disabled: { fill: 0xe4e9f0 },
};

export const BUTTON_LABEL_CSS: Record<ButtonVariant, string> = {
  primary: '#5a4310',
  ghost: '#4573a6',
  rest: '#50753e',
  disabled: '#596678',
};

export function buttonTexture(
  scene: ChipTextures,
  variant: ButtonVariant,
  width: number,
  height: number,
): string {
  return ensureRoundedRect(
    scene,
    `life-btn-${variant}-${width}x${height}`,
    width,
    height,
    Math.min(16, height / 2),
    BUTTON_STYLE[variant],
  );
}

export interface Button {
  image: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
}

export interface SwitchableButton {
  image: {
    setTexture(key: string): unknown;
    setInteractive(config: { useHandCursor: boolean }): unknown;
    disableInteractive(): unknown;
  };
  label: { setColor(color: string): unknown };
}

export interface ButtonShape {
  variant: ButtonVariant;
  width: number;
  height: number;
}

export function setButtonLive(
  scene: ChipTextures,
  { image, label }: SwitchableButton,
  { variant, width, height }: ButtonShape,
  live: boolean,
): void {
  const look = live ? variant : 'disabled';
  image.setTexture(buttonTexture(scene, look, width, height));
  label.setColor(BUTTON_LABEL_CSS[look]);
  if (live) image.setInteractive({ useHandCursor: true });
  else image.disableInteractive();
}

export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  variant: ButtonVariant,
  fontSize: TypeStep,
): Button {
  const image = scene.add.image(x, y, buttonTexture(scene, variant, width, height));
  const label = scene.add
    .text(x, y, text, {
      ...TEXT_STYLE,
      fontSize: px(fontSize),
      color: BUTTON_LABEL_CSS[variant],
    })
    .setOrigin(0.5);
  return { image, label };
}

export function addPressEffect(scene: Phaser.Scene, { image, label }: Button): void {
  image.on('pointerdown', () => {
    scene.tweens.killTweensOf([image, label]);
    scene.tweens.add({
      targets: [image, label],
      scale: 0.94,
      duration: 60,
      yoyo: true,
      ease: 'Sine.easeInOut',
      onStop: () => {
        image.setScale(1);
        label.setScale(1);
      },
    });
  });
}

export const DIM_ALPHA = 0.55;

export interface Scalable {
  setAlpha(alpha: number): Scalable;
  setScale(scale: number): Scalable;
}

export function popIn(scene: { tweens: OverlayTweens }, dim: object, inner: Scalable): void {
  scene.tweens.killTweensOf([dim, inner]);
  inner.setAlpha(0).setScale(0.92);
  scene.tweens.add({ targets: dim, alpha: { from: 0, to: 1 }, duration: 140 });
  scene.tweens.add({
    targets: inner,
    alpha: 1,
    scale: 1,
    duration: 190,
    ease: 'Back.easeOut',
  });
}

export function fadeIn(scene: { tweens: OverlayTweens }, dim: object, inner: Scalable): void {
  scene.tweens.killTweensOf([dim, inner]);
  inner.setAlpha(0).setScale(1);
  scene.tweens.add({ targets: dim, alpha: { from: 0, to: 1 }, duration: 140 });
  scene.tweens.add({ targets: inner, alpha: 1, duration: 190, ease: 'Sine.easeOut' });
}

export function restOverlay(
  scene: { tweens: OverlayTweens },
  dim: { setAlpha(alpha: number): unknown },
  inner: Scalable,
): void {
  scene.tweens.killTweensOf([dim, inner]);
  dim.setAlpha(1);
  inner.setAlpha(1).setScale(1);
}

export function fitFontSize(
  measure: (size: number) => number,
  maxWidth: number,
  preferred: number,
  floor: number,
): number {
  for (let size = preferred; size > floor; size--) {
    if (measure(size) <= maxWidth) return size;
  }
  return floor;
}

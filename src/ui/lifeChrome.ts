// The chrome both life scenes share: the night backdrop, the buttons, and
// the overlay entrance. Textures come from lifeTextures; this file is about
// placing them, so the lobby and the board keep one visual language.

import type Phaser from 'phaser';

import { HEIGHT, WIDTH } from '../gameConfig';
import { ensureRoundedRect } from './lifeTextures';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: '#e8f4ff' };

/**
 * The sky behind everything: a three-band night gradient, a warm glow low on
 * the horizon, a seeded scatter of stars, and a vignette top and bottom.
 * Seeded, not Math.random: the backdrop must not twinkle differently on
 * every visit, and a static render check needs a stable picture.
 */
export function drawBackdrop(scene: Phaser.Scene): void {
  const g = scene.add.graphics();
  const horizon = HEIGHT * 0.58;

  g.fillGradientStyle(0x060b1c, 0x060b1c, 0x101c3e, 0x101c3e, 1);
  g.fillRect(0, 0, WIDTH, horizon);
  g.fillGradientStyle(0x101c3e, 0x101c3e, 0x2b2547, 0x2b2547, 1);
  g.fillRect(0, horizon, WIDTH, HEIGHT - horizon);

  g.fillStyle(0xffb347, 0.05);
  g.fillEllipse(WIDTH / 2, HEIGHT + 60, WIDTH * 1.7, 420);
  g.fillStyle(0xffb347, 0.04);
  g.fillEllipse(WIDTH / 2, HEIGHT + 60, WIDTH * 1.1, 260);

  // Park-and-Miller LCG: cheap, deterministic, and plenty for star dust.
  let seed = 48271;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 70; i++) {
    const x = next() * WIDTH;
    const y = next() * HEIGHT * 0.6;
    g.fillStyle(0xdbe8ff, 0.15 + next() * 0.55);
    g.fillCircle(x, y, 0.7 + next() * 0.9);
  }

  g.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.35, 0.35, 0, 0);
  g.fillRect(0, 0, WIDTH, 110);
  g.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.35, 0.35);
  g.fillRect(0, HEIGHT - 110, WIDTH, 110);
}

export type ButtonVariant = 'primary' | 'ghost' | 'disabled';

const BUTTON_STYLE: Record<ButtonVariant, Parameters<typeof ensureRoundedRect>[5]> = {
  primary: { fill: 0xffb347, stroke: 0xffd28a },
  ghost: { fill: 0x0f1a33, stroke: 0x9fb4d8 },
  disabled: { fill: 0x3a4560, raised: false },
};

export const BUTTON_LABEL_CSS: Record<ButtonVariant, string> = {
  primary: '#06121f',
  ghost: '#e8f4ff',
  disabled: '#9fb4d8',
};

/**
 * The texture a button of this shape wears, generated on first use. Keyed by
 * variant and size so ルーレット can swap primary ⇄ disabled with setTexture
 * and equal-sized buttons share one canvas.
 */
export function buttonTexture(
  scene: Phaser.Scene,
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

/**
 * A rounded button with its label. Interactivity stays with the caller —
 * both scenes arm and disarm buttons through their own guard logic, and
 * that logic is exactly what this refit must not touch.
 */
export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  variant: ButtonVariant,
  fontSize: number,
): Button {
  const image = scene.add.image(x, y, buttonTexture(scene, variant, width, height));
  const label = scene.add
    .text(x, y, text, {
      ...TEXT_STYLE,
      fontSize: `${fontSize}px`,
      color: BUTTON_LABEL_CSS[variant],
    })
    .setOrigin(0.5);
  return { image, label };
}

/**
 * Press feedback: a quick dip on pointerdown. Registered alongside the
 * caller's own pointerdown handler, and only fires while the image is
 * interactive — a disabled button never dips.
 */
export function addPressEffect(scene: Phaser.Scene, { image, label }: Button): void {
  image.on('pointerdown', () => {
    scene.tweens.killTweensOf([image, label]);
    scene.tweens.add({
      targets: [image, label],
      scale: 0.94,
      duration: 60,
      yoyo: true,
      ease: 'Sine.easeInOut',
      // A press interrupted by anything (scene tear-down aside) must still
      // put the button back — killTweensOf strands whatever it interrupts.
      onStop: () => {
        image.setScale(1);
        label.setScale(1);
      },
    });
  });
}

/**
 * How dark the world behind an overlay goes — the dim rectangle's *fill*
 * alpha, set at construction. Phaser multiplies fill alpha by object alpha,
 * so the entrance below animates the object alpha to 1, never to this value:
 * both applied at once would square the dim down to ~0.30.
 */
export const DIM_ALPHA = 0.55;

/**
 * Plays an overlay's entrance: the dim fades in while the panel scales up.
 * Call after the container is visible.
 */
export function popIn(
  scene: Phaser.Scene,
  dim: Phaser.GameObjects.GameObject,
  inner: Phaser.GameObjects.Container,
): void {
  // Kill first, then drive every animated property from a known rest state:
  // a killed tween strands whatever it was mid-flight on.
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

/**
 * Brings an overlay's animated properties to rest. Called on close — an
 * overlay hidden mid-entrance would otherwise reappear half-scaled next
 * time, because setVisible does not finish tweens.
 */
export function restOverlay(
  scene: Phaser.Scene,
  dim: Phaser.GameObjects.Shape,
  inner: Phaser.GameObjects.Container,
): void {
  scene.tweens.killTweensOf([dim, inner]);
  dim.setAlpha(1);
  inner.setAlpha(1).setScale(1);
}

/**
 * The largest size in `[floor, preferred]` at which `measure` reports a width
 * within `maxWidth` — or `floor` when even that does not fit.
 *
 * Pure, and measured through a callback, because the thing being fitted is a
 * Phaser text whose width only the canvas knows: the caller owns the one
 * impure line, and the tests own the values. Steps down a point at a time
 * rather than scaling the object, because a scaled canvas texture is a
 * blurred one regardless of the face drawing it.
 *
 * The result panel's ranking rows need this: they are one unwrapped line on a
 * 420px canvas, and what they carry is not bounded by the layout — a
 * ten-character name, a family badge of up to nine 💍👶, and the award badges
 * all arrive at runtime, and a row that overruns is simply clipped.
 */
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

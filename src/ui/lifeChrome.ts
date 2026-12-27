import type Phaser from 'phaser';

import { HEIGHT, WIDTH } from '../gameConfig';
import type { FxTweens } from './life/fxScene';

export type OverlayTweens = Pick<FxTweens, 'add' | 'killTweensOf'>;

import { cssColor, ensureRoundedRect } from './lifeTextures';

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

export const ACCENT = 0xffb347;
export const ACCENT_CSS = cssColor(ACCENT);

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };

const HORIZON = 205;

interface ScenePalette {
  scene: 'school' | 'campus' | 'city';
  skyTop: number;
  skyBot: number;
  cloud: number;
  wall: number;
  roof: number;
  window: number;
  tree: number;
  treeDark: number;
  grassTop: number;
  grassBot: number;
  blossom: number | null;
  treesInFront?: true;
}

const SCENES: ScenePalette[] = [
  {
    scene: 'school',
    skyTop: 0x7fc7f2,
    skyBot: 0xd9f0fd,
    cloud: 0xffffff,
    wall: 0xf6efdf,
    roof: 0xdcc9a8,
    window: 0xbcd9f2,
    tree: 0x8dc76c,
    treeDark: 0x69ab55,
    grassTop: 0xc6e59d,
    grassBot: 0xa9d585,
    blossom: 0xf9c2d4,
  },
  {
    scene: 'school',
    skyTop: 0x4fb6ef,
    skyBot: 0xc3e9fb,
    cloud: 0xffffff,
    wall: 0xf6efdf,
    roof: 0xd9c49c,
    window: 0xa9d2f0,
    tree: 0x5fb257,
    treeDark: 0x3f8f46,
    grassTop: 0xa5d97f,
    grassBot: 0x84c268,
    blossom: null,
  },
  {
    scene: 'school',
    skyTop: 0x84b8dd,
    skyBot: 0xffe6c4,
    cloud: 0xfff4e4,
    wall: 0xf4e8d4,
    roof: 0xc9a377,
    window: 0xe3c9a4,
    tree: 0xe2953f,
    treeDark: 0xc2702f,
    grassTop: 0xd8d493,
    grassBot: 0xbcb474,
    blossom: 0xe8a15c,
  },
  {
    scene: 'campus',
    skyTop: 0x6f9fe0,
    skyBot: 0xcfdcf4,
    cloud: 0xffffff,
    wall: 0xecedf4,
    roof: 0x8d9bbb,
    window: 0x7ba4d8,
    tree: 0x6fa88c,
    treeDark: 0x4f8a72,
    grassTop: 0xb3d3a8,
    grassBot: 0x93bb8d,
    blossom: null,
  },
  {
    scene: 'city',
    treesInFront: true,
    skyTop: 0x7d6aa8,
    skyBot: 0xf7c98f,
    cloud: 0xe9b9a8,
    wall: 0x5d5878,
    roof: 0x443f5e,
    window: 0xffd08a,
    tree: 0x4f5c4a,
    treeDark: 0x3b4739,
    grassTop: 0x8f9a70,
    grassBot: 0x77835d,
    blossom: null,
  },
];

function makeRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

interface Point {
  x: number;
  y: number;
}

function sampleQuad(p0: Point, c: Point, p1: Point, steps: number): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * p0.x + 2 * mt * t * c.x + t * t * p1.x,
      y: mt * mt * p0.y + 2 * mt * t * c.y + t * t * p1.y,
    });
  }
  return pts;
}

function buildSchool(g: Phaser.GameObjects.Graphics, pal: ScenePalette, horizon: number): void {
  const bw = WIDTH * 0.46;
  const bh = horizon * 0.44;
  const bx = WIDTH * 0.5;
  const by = horizon - bh;

  g.fillStyle(pal.wall, 1);
  g.fillRoundedRect(bx, by, bw, bh, WIDTH * 0.012);
  g.fillStyle(pal.roof, 1);
  g.fillRect(bx, by, bw, bh * 0.13);

  const tw = bw * 0.2;
  const tx = bx + bw * 0.16;
  const ty = by - bh * 0.34;
  g.fillStyle(pal.wall, 1);
  g.fillRect(tx, ty, tw, bh * 0.4);
  g.fillStyle(pal.roof, 1);
  g.fillRect(tx, ty, tw, bh * 0.09);
  const clockR = tw * 0.3;
  const clockY = by - bh * 0.14;
  g.fillStyle(0xffffff, 1);
  g.fillCircle(tx + tw / 2, clockY, clockR);
  g.lineStyle(Math.max(1, WIDTH * 0.003), pal.roof, 1);
  g.strokeCircle(tx + tw / 2, clockY, clockR);

  const cols = 7;
  const rows = 3;
  g.fillStyle(pal.window, 1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      g.fillRect(
        bx + bw * (0.06 + (c * 0.88) / cols),
        by + bh * (0.26 + (r * 0.66) / rows),
        (bw * 0.72) / cols,
        (bh * 0.42) / rows,
      );
    }
  }
}

function buildCampus(g: Phaser.GameObjects.Graphics, pal: ScenePalette, horizon: number): void {
  const bw = WIDTH * 0.56;
  const bh = horizon * 0.42;
  const bx = WIDTH * 0.4;
  const by = horizon - bh;
  const unit = WIDTH * 0.004;

  g.fillStyle(pal.wall, 1);
  g.fillRect(bx, by + bh * 0.16, bw, bh * 0.84);
  g.fillStyle(pal.roof, 1);
  g.fillRect(bx, by + bh * 0.16, bw, bh * 0.1);

  const cw = bw * 0.38;
  const cx0 = bx + (bw - cw) / 2;
  g.fillStyle(pal.wall, 1);
  g.fillRect(cx0, by, cw, bh);

  g.fillStyle(pal.roof, 1);
  g.fillTriangle(cx0 - unit * 2, by, cx0 + cw / 2, by - bh * 0.24, cx0 + cw + unit * 2, by);

  const cupolaX = cx0 + cw / 2;
  const cupolaY = by - bh * 0.44;
  g.fillStyle(pal.wall, 1);
  g.fillRect(cupolaX - unit * 2, cupolaY, unit * 4, bh * 0.2);
  g.fillStyle(pal.roof, 1);
  g.fillEllipse(cupolaX, cupolaY, unit * 6, unit * 6.4);

  g.fillStyle(pal.wall, 1);
  g.lineStyle(Math.max(0.4, unit * 0.3), pal.roof, 1);
  for (let i = 0; i < 4; i++) {
    const colX = cx0 + cw * (0.1 + i * 0.24);
    const colW = cw * 0.1;
    const colY = by + bh * 0.32;
    const colH = bh * 0.68;
    g.fillRect(colX, colY, colW, colH);
    g.strokeRect(colX, colY, colW, colH);
  }

  const cols = 3;
  const ww = bw * 0.05;
  g.fillStyle(pal.window, 1);
  for (const side of [0, 1]) {
    for (let c = 0; c < cols; c++) {
      const wx = side === 0 ? bx + bw * 0.04 + c * ww * 1.8 : bx + bw * 0.96 - ww - c * ww * 1.8;
      const wy = by + bh * 0.44;
      const wh = bh * 0.38;
      g.fillRect(wx, wy + ww / 2, ww, wh - ww / 2);
      g.fillEllipse(wx + ww / 2, wy + ww / 2, ww, ww);
    }
  }
}

interface Tower {
  x: number;
  w: number;
  h: number;
  back?: true;
}

const TOWERS: Tower[] = [
  { x: 0.01, w: 0.13, h: 0.5, back: true },
  { x: 0.15, w: 0.1, h: 0.7, back: true },
  { x: 0.27, w: 0.15, h: 0.95 },
  { x: 0.44, w: 0.11, h: 0.6 },
  { x: 0.57, w: 0.17, h: 1 },
  { x: 0.76, w: 0.12, h: 0.76 },
  { x: 0.89, w: 0.12, h: 0.52, back: true },
];

function buildCity(g: Phaser.GameObjects.Graphics, pal: ScenePalette, horizon: number): void {
  TOWERS.forEach((t, i) => {
    const tx = WIDTH * t.x;
    const tw = Math.min(WIDTH * t.w, WIDTH - tx);
    const th = horizon * 0.86 * t.h;
    const ty = horizon - th;
    const alpha = t.back ? 0.5 : 1;

    g.fillStyle(t.back ? pal.roof : pal.wall, alpha);
    g.fillRect(tx, ty, tw, th);

    if (t.h > 0.9) {
      g.fillStyle(pal.roof, alpha);
      g.fillRect(tx + tw / 2 - WIDTH * 0.0035, ty - horizon * 0.11, WIDTH * 0.007, horizon * 0.11);
    }
    if (t.back) return;

    const cols = 4;
    const rows = 6;
    g.fillStyle(pal.window, 0.92);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r * 7 + c * 3 + i * 5) % 4 === 0) continue;
        g.fillRect(
          tx + tw * (0.12 + (c * 0.76) / cols),
          ty + th * (0.08 + (r * 0.84) / rows),
          (tw * 0.6) / cols,
          (th * 0.46) / rows,
        );
      }
    }
  });
}

function drawClouds(
  g: Phaser.GameObjects.Graphics,
  pal: ScenePalette,
  horizon: number,
  rand: () => number,
): void {
  g.fillStyle(pal.cloud, 0.62);
  for (let i = 0; i < 5; i++) {
    const cx = rand() * WIDTH;
    const cy = horizon * (0.12 + rand() * 0.34);
    const rx = WIDTH * (0.06 + rand() * 0.05);
    g.fillEllipse(cx, cy, rx * 2, rx * 0.84);
    g.fillEllipse(cx + rx * 0.5, cy + rx * 0.1, rx * 1.24, rx * 0.68);
    g.fillEllipse(cx - rx * 0.55, cy + rx * 0.12, rx, rx * 0.6);
  }
}

function drawTrees(
  g: Phaser.GameObjects.Graphics,
  pal: ScenePalette,
  horizon: number,
  rand: () => number,
): void {
  for (let i = 0; i < 6; i++) {
    const tx = WIDTH * (0.06 + rand() * 0.9);
    const tr = WIDTH * (0.035 + rand() * 0.025);
    g.fillStyle(pal.tree, 1);
    g.fillCircle(tx, horizon - tr * 0.7, tr);
    g.fillStyle(pal.treeDark, 1);
    g.fillCircle(tx - tr * 0.6, horizon - tr * 0.4, tr * 0.7);
  }
}

function drawGrass(g: Phaser.GameObjects.Graphics, pal: ScenePalette, horizon: number): void {
  const edgeY = horizon - 12;
  const crestY = horizon - 20;
  const curve = sampleQuad(
    { x: 0, y: edgeY },
    { x: WIDTH / 2, y: crestY },
    { x: WIDTH, y: edgeY },
    24,
  );

  g.fillGradientStyle(pal.grassTop, pal.grassTop, pal.grassBot, pal.grassBot, 1);
  g.beginPath();
  g.moveTo(curve[0].x, curve[0].y);
  for (let i = 1; i < curve.length; i++) g.lineTo(curve[i].x, curve[i].y);
  g.lineTo(WIDTH, HEIGHT);
  g.lineTo(0, HEIGHT);
  g.closePath();
  g.fillPath();
}

function drawBlossom(g: Phaser.GameObjects.Graphics, pal: ScenePalette, rand: () => number): void {
  if (pal.blossom === null) return;

  const branch = sampleQuad(
    { x: 0, y: HEIGHT * 0.012 },
    { x: WIDTH * 0.16, y: HEIGHT * 0.045 },
    { x: WIDTH * 0.34, y: HEIGHT * 0.018 },
    16,
  );
  g.lineStyle(WIDTH * 0.012, 0x8a6a52, 1);
  g.beginPath();
  g.moveTo(branch[0].x, branch[0].y);
  for (let i = 1; i < branch.length; i++) g.lineTo(branch[i].x, branch[i].y);
  g.strokePath();

  g.fillStyle(pal.blossom, 0.92);
  for (let i = 0; i < 22; i++) {
    const r = WIDTH * (0.014 + rand() * 0.016);
    const px = Math.max(r, WIDTH * (rand() * 0.36 - 0.01));
    const py = Math.max(r, HEIGHT * (rand() * 0.055));
    g.fillCircle(px, py, r);
  }
}

export function drawBackdrop(scene: Phaser.Scene, stage: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const pal = SCENES[stage];
  const horizon = HORIZON;

  g.fillGradientStyle(pal.skyTop, pal.skyTop, pal.skyBot, pal.skyBot, 1);
  g.fillRect(0, 0, WIDTH, HEIGHT);

  const rand = makeRandom(48271);
  drawClouds(g, pal, horizon, rand);

  const treeLine = (): void => drawTrees(g, pal, horizon, rand);
  if (!pal.treesInFront) treeLine();

  const build =
    pal.scene === 'campus' ? buildCampus : pal.scene === 'city' ? buildCity : buildSchool;
  build(g, pal, horizon);

  drawGrass(g, pal, horizon);
  drawBlossom(g, pal, rand);
  if (pal.treesInFront) treeLine();

  return g;
}

export type ButtonVariant = 'primary' | 'ghost' | 'rest' | 'disabled';

export const BUTTON_STYLE: Record<ButtonVariant, Parameters<typeof ensureRoundedRect>[5]> = {
  primary: { fill: 0xf7c948, stroke: 0xe0a92b },
  ghost: { fill: 0xffffff, stroke: 0xb8d9f7 },
  rest: { fill: 0xffffff, stroke: 0xcfe8bd },
  disabled: { fill: 0xe4e9f0, raised: false },
};

export const BUTTON_LABEL_CSS: Record<ButtonVariant, string> = {
  primary: '#5a4310',
  ghost: '#4573a6',
  rest: '#50753e',
  disabled: '#a7b6cd',
};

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

import { TIERS, type Tier } from '@aoharu/life-core';
import type Phaser from 'phaser';
import {
  FEET_UNITS,
  HEAD_CENTER_UNITS,
  HEAD_RADIUS_UNITS,
  NECKLINE_UNITS,
  PAWN_HEIGHT,
  PAWN_SCALE,
  PAWN_WIDTH,
  TILE_SIZE,
} from './lifeLayout';
import { CARD_THEME, HEART_THEME, PAYDAY_THEME, TIER_THEME } from './lifeTheme';
import { PLAYER_COLORS } from './playerColors';

function shade(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}

export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function chipGradient(fill: number): { top: number; bottom: number } {
  const lift = (color: number, amount: number) => {
    const r = Math.min(255, ((color >> 16) & 0xff) + amount);
    const g = Math.min(255, ((color >> 8) & 0xff) + amount);
    const b = Math.min(255, (color & 0xff) + amount);
    return (r << 16) | (g << 8) | b;
  };
  return { top: lift(shade(fill, 1.06), 6), bottom: shade(fill, 0.9) };
}

export const PAWN_TEXTURES = PLAYER_COLORS.map((_, seat) => `life-pawn-${seat}`);

export function tileTexture(tier: Tier | 'start' | 'goal' | 'card' | 'heart' | 'payday'): string {
  return `life-tile-${tier}`;
}

export function badgeTexture(tier: Tier | 'heart' | 'card' | 'payday'): string {
  return `life-badge-${tier}`;
}

export const STAR_TEXTURE = 'life-star';
export const SPARK_TEXTURE = 'life-spark';
export const CONFETTI_TEXTURE = 'life-confetti';
export const PETAL_TEXTURE = 'life-petal';
export const SPINNER_TEXTURE = 'life-spinner';
export const YOU_RING_TEXTURES = PLAYER_COLORS.map((_, seat) => `life-you-ring-${seat}`);

export const CHIP_PAD = 8;
const CHIP_RADIUS = 13;
export const CHIP_SIZE = TILE_SIZE - 10;
export const ENDPOINT_CHIP_SIZE = CHIP_SIZE + 14;

export interface RoundedRectStyle {
  fill: number;
  stroke?: number;
  strokeWidth?: number;
  shadow?: boolean;
  raised?: boolean;
}

type ChipContext = Pick<
  CanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'beginPath'
  | 'moveTo'
  | 'arcTo'
  | 'closePath'
  | 'fill'
  | 'stroke'
  | 'clip'
  | 'fillRect'
  | 'createLinearGradient'
  | 'fillStyle'
  | 'strokeStyle'
  | 'lineWidth'
  | 'shadowColor'
  | 'shadowBlur'
  | 'shadowOffsetY'
>;

export interface ChipTextures {
  textures: {
    exists(key: string): boolean;
    createCanvas(
      key: string,
      width: number,
      height: number,
    ): { getContext(): ChipContext; refresh(): unknown } | null;
  };
}

function traceRoundedRect(
  ctx: ChipContext,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function reliefOf(ctx: ChipContext, fill: number, height: number): CanvasGradient {
  const { top, bottom } = chipGradient(fill);
  const body = ctx.createLinearGradient(0, CHIP_PAD, 0, CHIP_PAD + height);
  body.addColorStop(0, cssColor(top));
  body.addColorStop(1, cssColor(bottom));
  return body;
}

export function ensureRoundedRect(
  scene: ChipTextures,
  key: string,
  width: number,
  height: number,
  radius: number,
  style: RoundedRectStyle,
): string {
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, width + CHIP_PAD * 2, height + CHIP_PAD * 2);
  if (!texture) return key;
  const ctx = texture.getContext();
  const { fill, stroke, strokeWidth = 2, shadow = true, raised = false } = style;

  ctx.save();
  if (shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
  }
  traceRoundedRect(ctx, CHIP_PAD, CHIP_PAD, width, height, radius);
  ctx.fillStyle = raised ? reliefOf(ctx, fill, height) : cssColor(fill);
  ctx.fill();
  ctx.restore();

  if (raised) {
    ctx.save();
    traceRoundedRect(ctx, CHIP_PAD, CHIP_PAD, width, height, radius);
    ctx.clip();
    const gloss = ctx.createLinearGradient(0, CHIP_PAD, 0, CHIP_PAD + height * 0.55);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(CHIP_PAD, CHIP_PAD, width, height * 0.55);
    traceRoundedRect(ctx, CHIP_PAD + 1.5, CHIP_PAD + 1.5, width - 3, height - 3, radius - 1.5);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  if (stroke !== undefined) {
    traceRoundedRect(ctx, CHIP_PAD, CHIP_PAD, width, height, radius);
    ctx.strokeStyle = cssColor(stroke);
    ctx.lineWidth = strokeWidth;
    ctx.stroke();
  }

  texture.refresh();
  return key;
}

const BADGE_RADIUS = 21;
const BADGE_SIZE = BADGE_RADIUS * 2 + 4;

function drawBadge(scene: Phaser.Scene, key: string, color: number): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, BADGE_SIZE, BADGE_SIZE);
  if (!texture) return;
  const ctx = texture.getContext();
  const centre = BADGE_SIZE / 2;

  const recess = ctx.createLinearGradient(0, centre - BADGE_RADIUS, 0, centre + BADGE_RADIUS);
  recess.addColorStop(0, cssColor(shade(color, 0.7)));
  recess.addColorStop(1, cssColor(shade(color, 1.2)));
  ctx.beginPath();
  ctx.arc(centre, centre, BADGE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = recess;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(centre, centre, BADGE_RADIUS - 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(centre, centre, BADGE_RADIUS - 1.5, Math.PI * 0.15, Math.PI * 0.85);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  texture.refresh();
}

function drawPawn(scene: Phaser.Scene, key: string, color: number): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const s = PAWN_SCALE;
  const cx = PAWN_WIDTH / 2;
  const feet = PAWN_HEIGHT - FEET_UNITS * s;

  g.fillStyle(0x000000, 0.28);
  g.fillEllipse(cx, feet + 1 * s, 26 * s, 9 * s);
  g.fillStyle(0x3d4a63, 1);
  g.fillRoundedRect(cx - 6.5 * s, feet - 12 * s, 5 * s, 12 * s, 2.4 * s);
  g.fillRoundedRect(cx + 1.5 * s, feet - 12 * s, 5 * s, 12 * s, 2.4 * s);
  g.fillStyle(color, 1);
  g.fillTriangle(
    cx - HEAD_RADIUS_UNITS * s,
    feet - 11 * s,
    cx + HEAD_RADIUS_UNITS * s,
    feet - 11 * s,
    cx,
    feet - NECKLINE_UNITS * s,
  );
  g.fillRoundedRect(
    cx - HEAD_RADIUS_UNITS * s,
    feet - 18 * s,
    HEAD_RADIUS_UNITS * 2 * s,
    7.5 * s,
    3 * s,
  );
  g.lineStyle(1.8 * s, 0xffffff, 1);
  g.strokeRoundedRect(
    cx - HEAD_RADIUS_UNITS * s,
    feet - 18 * s,
    HEAD_RADIUS_UNITS * 2 * s,
    7.5 * s,
    3 * s,
  );
  g.fillStyle(0xffffff, 1);
  g.fillTriangle(cx - 4.5 * s, feet - 25 * s, cx + 4.5 * s, feet - 25 * s, cx, feet - 19.5 * s);
  g.fillStyle(0xe8695f, 1);
  g.fillCircle(cx, feet - 20.5 * s, 2.8 * s);
  g.fillStyle(0xffe2cb, 1);
  g.fillCircle(cx, feet - HEAD_CENTER_UNITS * s, HEAD_RADIUS_UNITS * s);
  g.fillStyle(shade(color, 0.35), 1);
  g.slice(cx, feet - HEAD_CENTER_UNITS * s, HEAD_RADIUS_UNITS * s, Math.PI, 0, false);
  g.fillPath();
  g.fillStyle(0x3a2c22, 1);
  g.fillCircle(cx - 3.8 * s, feet - 32 * s, 1.6 * s);
  g.fillCircle(cx + 3.8 * s, feet - 32 * s, 1.6 * s);
  g.lineStyle(1.1 * s, 0xcf8f76, 1);
  g.beginPath();
  g.arc(cx, feet - 29.5 * s, 3 * s, 0.2, Math.PI - 0.2, false);
  g.strokePath();

  g.generateTexture(key, PAWN_WIDTH, PAWN_HEIGHT);
  g.destroy();
}

const SPINNER_SIZE = 24;

function drawSpinner(scene: Phaser.Scene): void {
  if (scene.textures.exists(SPINNER_TEXTURE)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const centre = SPINNER_SIZE / 2;

  g.lineStyle(3, 0x06121f, 1);
  g.beginPath();
  g.arc(centre, centre, centre - 3, -Math.PI / 2, Math.PI, false);
  g.strokePath();

  g.generateTexture(SPINNER_TEXTURE, SPINNER_SIZE, SPINNER_SIZE);
  g.destroy();
}

const YOU_RING_STROKE = 3;
const YOU_RING_RIM = 1;
const YOU_RING_BAND = YOU_RING_STROKE + YOU_RING_RIM * 2;
export const YOU_RING_SIZE = CHIP_SIZE + YOU_RING_BAND;
const YOU_RING_RADIUS = CHIP_RADIUS;
export const YOU_RING_ENDPOINT_SCALE = (ENDPOINT_CHIP_SIZE + YOU_RING_BAND) / YOU_RING_SIZE;

function drawYouRing(scene: Phaser.Scene, key: string, color: number): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const inset = YOU_RING_BAND / 2;
  const side = YOU_RING_SIZE - inset * 2;

  g.lineStyle(YOU_RING_BAND, 0x22406b, 1);
  g.strokeRoundedRect(inset, inset, side, side, YOU_RING_RADIUS);
  g.lineStyle(YOU_RING_STROKE, color, 1);
  g.strokeRoundedRect(inset, inset, side, side, YOU_RING_RADIUS);

  g.generateTexture(key, YOU_RING_SIZE, YOU_RING_SIZE);
  g.destroy();
}

function drawGrains(scene: Phaser.Scene): void {
  if (!scene.textures.exists(STAR_TEXTURE)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffe28a, 1);
    g.fillTriangle(7, 0, 5, 7, 9, 7);
    g.fillTriangle(7, 14, 5, 7, 9, 7);
    g.fillTriangle(0, 7, 7, 5, 7, 9);
    g.fillTriangle(14, 7, 7, 5, 7, 9);
    g.generateTexture(STAR_TEXTURE, 14, 14);
    g.destroy();
  }
  if (!scene.textures.exists(SPARK_TEXTURE)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(4, 4, 4);
    g.generateTexture(SPARK_TEXTURE, 8, 8);
    g.destroy();
  }
  if (!scene.textures.exists(CONFETTI_TEXTURE)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 8, 5);
    g.generateTexture(CONFETTI_TEXTURE, 8, 5);
    g.destroy();
  }
  if (!scene.textures.exists(PETAL_TEXTURE)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(5, 3, 10, 6);
    g.generateTexture(PETAL_TEXTURE, 10, 6);
    g.destroy();
  }
}

export function ensureLifeTextures(scene: Phaser.Scene): void {
  for (const tier of TIERS) {
    const theme = TIER_THEME[tier];
    ensureRoundedRect(scene, tileTexture(tier), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
      fill: theme.fill,
      stroke: theme.stroke,
      raised: true,
    });
    drawBadge(scene, badgeTexture(tier), theme.badge);
  }
  ensureRoundedRect(scene, tileTexture('start'), ENDPOINT_CHIP_SIZE, ENDPOINT_CHIP_SIZE, 17, {
    fill: 0x4cb87f,
    stroke: 0x3da06c,
    raised: true,
  });
  ensureRoundedRect(scene, tileTexture('goal'), ENDPOINT_CHIP_SIZE, ENDPOINT_CHIP_SIZE, 17, {
    fill: 0xef6f8e,
    stroke: 0xd75a78,
    raised: true,
  });
  ensureRoundedRect(scene, tileTexture('card'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: CARD_THEME.fill,
    stroke: CARD_THEME.stroke,
    raised: true,
  });
  drawBadge(scene, badgeTexture('card'), CARD_THEME.badge);
  ensureRoundedRect(scene, tileTexture('heart'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: HEART_THEME.fill,
    stroke: HEART_THEME.stroke,
    raised: true,
  });
  drawBadge(scene, badgeTexture('heart'), HEART_THEME.badge);
  ensureRoundedRect(scene, tileTexture('payday'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: PAYDAY_THEME.fill,
    stroke: PAYDAY_THEME.stroke,
    raised: true,
  });
  drawBadge(scene, badgeTexture('payday'), PAYDAY_THEME.badge);
  PLAYER_COLORS.forEach((color, seat) => {
    drawPawn(scene, PAWN_TEXTURES[seat], color);
    drawYouRing(scene, YOU_RING_TEXTURES[seat], color);
  });
  drawGrains(scene);
  drawSpinner(scene);
}

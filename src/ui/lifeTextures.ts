// Every texture 人生ゲーム draws from, generated once per game instance.
//
// Same idea as birdTexture.ts, scaled up: the board's chips, the pawns, the
// buttons and the particle grains are all painted into canvas textures here,
// so the scenes place images instead of layering primitives — and the two
// life scenes cannot drift apart visually, because neither owns a colour.

import type Phaser from 'phaser';

import { TIERS, type Tier } from '../core/life/board';
import { TILE_SIZE } from './lifeLayout';
import { TIER_THEME } from './lifeTheme';
import { PLAYER_COLORS } from './playerColors';

/** Multiplies a colour's channels by `factor`, clamped — poor man's shade. */
function shade(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}

/** One pawn texture per seat, in seat order. */
export const PAWN_TEXTURES = PLAYER_COLORS.map((_, seat) => `life-pawn-${seat}`);
/** Canvas size of one pawn. */
const PAWN_WIDTH = 34;
const PAWN_HEIGHT = 42;

/** The chip a square of `tier` is drawn with; endpoints and カードマス get their own. */
export function tileTexture(tier: Tier | 'start' | 'goal' | 'card'): string {
  return `life-tile-${tier}`;
}

export const ARROW_TEXTURE = 'life-arrow';
export const STAR_TEXTURE = 'life-star';
export const SPARK_TEXTURE = 'life-spark';
export const CONFETTI_TEXTURE = 'life-confetti';
export const SPINNER_TEXTURE = 'life-spinner';

/** Padding a chip's canvas keeps around the tile, for the baked shadow. */
const CHIP_PAD = 8;
const CHIP_RADIUS = 14;
/**
 * The chip drawn inside a tile cell — smaller than TILE_SIZE on purpose, so
 * the path ribbon and its arrows stay visible in the gaps between squares.
 */
export const CHIP_SIZE = TILE_SIZE - 10;

interface RoundedRectStyle {
  fill: number;
  stroke?: number;
  strokeWidth?: number;
  /** Bakes a drop shadow (and pads the canvas for it). Defaults on. */
  shadow?: boolean;
  /** Bakes a light top / dark bottom pass so the shape reads as raised. */
  raised?: boolean;
}

/**
 * A rounded-rect texture — chip, button or panel — keyed by the caller, drawn
 * once. The canvas is `width + 2*CHIP_PAD` square of the shape so the baked
 * shadow has room; images made from these should offset their display origin
 * by nothing, since the shape itself stays centred in the canvas.
 */
export function ensureRoundedRect(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  radius: number,
  style: RoundedRectStyle,
): string {
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const { fill, stroke, strokeWidth = 2, shadow = true, raised = true } = style;

  if (shadow) {
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(CHIP_PAD + 1, CHIP_PAD + 4, width, height, radius);
  }
  g.fillStyle(fill, 1);
  g.fillRoundedRect(CHIP_PAD, CHIP_PAD, width, height, radius);
  if (raised) {
    g.fillStyle(0xffffff, 0.09);
    g.fillRoundedRect(CHIP_PAD + 2, CHIP_PAD + 2, width - 4, height / 2 - 2, {
      tl: radius - 2,
      tr: radius - 2,
      bl: 0,
      br: 0,
    });
    g.fillStyle(0x000000, 0.14);
    g.fillRoundedRect(CHIP_PAD + 2, CHIP_PAD + height - height / 4, width - 4, height / 4 - 2, {
      tl: 0,
      tr: 0,
      bl: radius - 2,
      br: radius - 2,
    });
  }
  if (stroke !== undefined) {
    g.lineStyle(strokeWidth, stroke, 1);
    g.strokeRoundedRect(CHIP_PAD, CHIP_PAD, width, height, radius);
  }

  g.generateTexture(key, width + CHIP_PAD * 2, height + CHIP_PAD * 2);
  g.destroy();
  return key;
}

function drawPawn(scene: Phaser.Scene, key: string, color: number): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const cx = PAWN_WIDTH / 2;
  const outline = 0x06121f;

  // Ground shadow, so the pawn sits on the tile instead of floating.
  g.fillStyle(0x000000, 0.35);
  g.fillEllipse(cx, PAWN_HEIGHT - 4, 24, 7);
  // Body: the classic pin — a cone with a rounded base.
  g.fillStyle(shade(color, 0.82), 1);
  g.fillTriangle(cx - 9, PAWN_HEIGHT - 7, cx + 9, PAWN_HEIGHT - 7, cx, 15);
  g.fillEllipse(cx, PAWN_HEIGHT - 8, 18, 8);
  g.lineStyle(2, outline, 1);
  g.strokeEllipse(cx, PAWN_HEIGHT - 8, 18, 8);
  // Head, with a glint and a simple face.
  g.fillStyle(color, 1);
  g.fillCircle(cx, 12, 9);
  g.lineStyle(2, outline, 1);
  g.strokeCircle(cx, 12, 9);
  g.fillStyle(0xffffff, 0.5);
  g.fillCircle(cx - 3.5, 8.5, 2.5);
  g.fillStyle(outline, 1);
  g.fillCircle(cx - 3, 13, 1.5);
  g.fillCircle(cx + 3, 13, 1.5);

  g.generateTexture(key, PAWN_WIDTH, PAWN_HEIGHT);
  g.destroy();
}

function drawArrow(scene: Phaser.Scene): void {
  if (scene.textures.exists(ARROW_TEXTURE)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  // A chevron pointing right; the scene rotates it along the path.
  g.lineStyle(3, 0x8fa8d8, 0.9);
  g.beginPath();
  g.moveTo(3, 3);
  g.lineTo(10, 8);
  g.lineTo(3, 13);
  g.strokePath();
  g.generateTexture(ARROW_TEXTURE, 14, 16);
  g.destroy();
}

/** The waiting ring's canvas, square so it turns about its own middle. */
const SPINNER_SIZE = 24;

/**
 * The ring that turns on a button while its write is in flight.
 *
 * Three quarters of a circle, not a whole one: the gap is the only thing that
 * makes the rotation readable. Drawn in the primary button's label colour,
 * since that is the one place it is ever shown.
 */
function drawSpinner(scene: Phaser.Scene): void {
  if (scene.textures.exists(SPINNER_TEXTURE)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const centre = SPINNER_SIZE / 2;

  g.lineStyle(3, 0x06121f, 1);
  g.beginPath();
  // From twelve o'clock round to nine, leaving the last quarter open.
  g.arc(centre, centre, centre - 3, -Math.PI / 2, Math.PI, false);
  g.strokePath();

  g.generateTexture(SPINNER_TEXTURE, SPINNER_SIZE, SPINNER_SIZE);
  g.destroy();
}

function drawGrains(scene: Phaser.Scene): void {
  if (!scene.textures.exists(STAR_TEXTURE)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    // A four-point sparkle: two overlapping slim triangles per axis.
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
}

/**
 * Everything the board scene needs. Chips are keyed per tier so drawBoard
 * can place one image per square; スタート and ゴール get their own dress.
 */
export function ensureLifeTextures(scene: Phaser.Scene): void {
  for (const tier of TIERS) {
    const theme = TIER_THEME[tier];
    ensureRoundedRect(scene, tileTexture(tier), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
      fill: theme.fill,
      stroke: theme.stroke,
    });
  }
  ensureRoundedRect(scene, tileTexture('start'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: 0x1d2b4d,
    stroke: 0x4a5f8f,
  });
  ensureRoundedRect(scene, tileTexture('goal'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: 0x2c2440,
    stroke: 0xffb347,
  });
  // カードマス: a teal chip. The four tiers run green (great/good) to red
  // (bad/terrible), start is navy blue and goal is purple/gold — teal is
  // the one hue none of them touch, so a card square can't be mistaken for
  // an event tile or either endpoint at a glance.
  ensureRoundedRect(scene, tileTexture('card'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: 0x123b3d,
    stroke: 0x4fd8c4,
  });
  PLAYER_COLORS.forEach((color, seat) => {
    drawPawn(scene, PAWN_TEXTURES[seat], color);
  });
  drawArrow(scene);
  drawGrains(scene);
  drawSpinner(scene);
}

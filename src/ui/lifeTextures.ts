// Every texture 人生ゲーム draws from, generated once per game instance.
//
// Same idea as birdTexture.ts, scaled up: the board's chips, the pawns, the
// buttons and the particle grains are all painted into canvas textures here,
// so the scenes place images instead of layering primitives — and the two
// life scenes cannot drift apart visually, because neither owns a colour.

import type Phaser from 'phaser';

import { TIERS, type Tier } from '../core/life/board';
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

/** Multiplies a colour's channels by `factor`, clamped — poor man's shade. */
function shade(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return (r << 16) | (g << 8) | b;
}

/** A packed colour as the `#rrggbb` string the canvas 2D API wants. */
export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/**
 * The two stops a chip's vertical gradient runs between, derived from the
 * chip's one `fill` so the theme stays a single colour per chip. Multiplying
 * alone gives a clear highlight on the mid-brightness endpoint chips (start's
 * green, goal's pink), so the top stop also gets a small additive lift on top
 * of that; on 0xfbf6ec — the cream fill shared by every tier chip, ハートマス,
 * カードマス and 給料マス — that lift clips to pure white on every channel, so
 * it reads as a flat sheen there rather than a highlight.
 */
export function chipGradient(fill: number): { top: number; bottom: number } {
  const lift = (color: number, amount: number) => {
    const r = Math.min(255, ((color >> 16) & 0xff) + amount);
    const g = Math.min(255, ((color >> 8) & 0xff) + amount);
    const b = Math.min(255, (color & 0xff) + amount);
    return (r << 16) | (g << 8) | b;
  };
  return { top: lift(shade(fill, 1.06), 6), bottom: shade(fill, 0.9) };
}

/** One pawn texture per seat, in seat order. */
export const PAWN_TEXTURES = PLAYER_COLORS.map((_, seat) => `life-pawn-${seat}`);

/** The chip a square of `tier` is drawn with; endpoints and カードマス get their own. */
export function tileTexture(tier: Tier | 'start' | 'goal' | 'card' | 'heart' | 'payday'): string {
  return `life-tile-${tier}`;
}

/** The recessed disc behind a tier chip's icon; ハートマス, カードマス and 給料マス wear one too. */
export function badgeTexture(tier: Tier | 'heart' | 'card' | 'payday'): string {
  return `life-badge-${tier}`;
}

export const STAR_TEXTURE = 'life-star';
export const SPARK_TEXTURE = 'life-spark';
export const CONFETTI_TEXTURE = 'life-confetti';
export const SPINNER_TEXTURE = 'life-spinner';
/** One ring texture per seat, in seat order — see `drawYouRing`. */
export const YOU_RING_TEXTURES = PLAYER_COLORS.map((_, seat) => `life-you-ring-${seat}`);

/**
 * Padding a chip's canvas keeps around the tile, for the baked shadow —
 * every `ensureRoundedRect` texture (a button included) is this much
 * taller/wider than the shape it draws. Exported so a layout test can
 * measure a button's real *padded* footprint instead of just its visible
 * face — see LifeScene's SPIN_BUTTON_Y comment for why the two disagree
 * and which one a system safe area actually has to clear.
 */
export const CHIP_PAD = 8;
const CHIP_RADIUS = 13;
/**
 * The chip drawn inside a tile cell — smaller than TILE_SIZE on purpose, so
 * the path ribbon stays visible in the gaps between squares.
 */
export const CHIP_SIZE = TILE_SIZE - 10;
/**
 * スタート and ゴール draw a bigger chip than the squares between them: they
 * are the two ends of the walk, and they carry a word rather than an icon.
 * Named here rather than typed at each of its (now three) uses — the ring
 * below has to know how much chip it is meant to hug.
 */
export const ENDPOINT_CHIP_SIZE = CHIP_SIZE + 14;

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
 * Traces a rounded rectangle into `ctx`'s current path. arcTo rather than the
 * newer ctx.roundRect, which older iOS Safari lacks.
 */
function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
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

/**
 * A rounded-rect texture — chip, button or panel — keyed by the caller, drawn
 * once. The canvas is `width + 2*CHIP_PAD` square of the shape so the baked
 * shadow has room; images made from these should offset their display origin
 * by nothing, since the shape itself stays centred in the canvas.
 *
 * Drawn through a CanvasTexture rather than Phaser Graphics: the 2D context's
 * gradients and blurred shadows are what keep the shapes from reading flat.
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
  const texture = scene.textures.createCanvas(key, width + CHIP_PAD * 2, height + CHIP_PAD * 2);
  if (!texture) return key;
  const ctx = texture.getContext();
  const { fill, stroke, strokeWidth = 2, shadow = true, raised = true } = style;

  // Body and shadow in one pass: with shadow state set, the fill paints both.
  ctx.save();
  if (shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 3;
  }
  traceRoundedRect(ctx, CHIP_PAD, CHIP_PAD, width, height, radius);
  const body = ctx.createLinearGradient(0, CHIP_PAD, 0, CHIP_PAD + height);
  if (raised) {
    const { top, bottom } = chipGradient(fill);
    body.addColorStop(0, cssColor(top));
    body.addColorStop(1, cssColor(bottom));
  } else {
    body.addColorStop(0, cssColor(fill));
    body.addColorStop(1, cssColor(fill));
  }
  ctx.fillStyle = body;
  ctx.fill();
  ctx.restore();

  if (raised) {
    // Gloss: a white cap fading out halfway down, clipped to the chip.
    ctx.save();
    traceRoundedRect(ctx, CHIP_PAD, CHIP_PAD, width, height, radius);
    ctx.clip();
    const gloss = ctx.createLinearGradient(0, CHIP_PAD, 0, CHIP_PAD + height * 0.55);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(CHIP_PAD, CHIP_PAD, width, height * 0.55);
    // A light inner line under the top edge sells the bevel.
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

/** Badge canvas size: the disc plus a pixel of breathing room per side. */
const BADGE_RADIUS = 21;
const BADGE_SIZE = BADGE_RADIUS * 2 + 4;

/**
 * The disc behind a tier icon, shaded opposite to the chip — dark at the top,
 * light at the bottom — so it reads as a recess in the raised chip.
 */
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

  // A dark upper rim and a light lower arc: the inner-shadow half of a recess.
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

/**
 * A student, drawn rather than generated: head, hair, blazer, ribbon, legs.
 *
 * The blazer takes the seat colour — that is what identifies a player, and
 * why PLAYER_COLORS keeps its role. Drawing the pawn instead of shipping four
 * avatar images keeps the four seats to four palettes.
 *
 * Every measurement below is scaled by `s`, not hand-retyped, so a future
 * rescale of `PAWN_WIDTH` carries every proportion with it instead of
 * requiring this whole body to be worked out by hand again — every number
 * here was originally tuned against a 30px-wide pawn, so `s` is 1 exactly
 * at that width. `s`, the head's radius/centre, the blazer's shoulder
 * point and the feet line are all imported from `lifeLayout.ts` rather than
 * hand-typed here a second time — that file's clearance math (the
 * same-square "head visibility" rule) reasons about this exact head and
 * torso, and FIX G shipped after two rounds of the drawn pawn and the
 * clearance math quietly disagreeing about its shape.
 */
function drawPawn(scene: Phaser.Scene, key: string, color: number): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const s = PAWN_SCALE;
  const cx = PAWN_WIDTH / 2;
  const feet = PAWN_HEIGHT - FEET_UNITS * s;

  // Ground shadow, so the student stands on the grass instead of floating.
  g.fillStyle(0x000000, 0.28);
  g.fillEllipse(cx, feet + 1 * s, 26 * s, 9 * s);
  // Legs.
  g.fillStyle(0x3d4a63, 1);
  g.fillRoundedRect(cx - 6.5 * s, feet - 12 * s, 5 * s, 12 * s, 2.4 * s);
  g.fillRoundedRect(cx + 1.5 * s, feet - 12 * s, 5 * s, 12 * s, 2.4 * s);
  // Blazer, in the seat colour, rimmed white so it reads on any square —
  // its shoulder point is `NECKLINE_UNITS` above the feet line, the same
  // landmark `lifeLayout.ts`'s `BODY_HALF_WIDTH`/`BODY_CENTER_DY` measure
  // from, and its half-width reuses `HEAD_RADIUS_UNITS` (the same brush as
  // the head, below — not a coincidence introduced here, the original art
  // draws the shoulders exactly as wide as the head).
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
  // Collar and ribbon.
  g.fillStyle(0xffffff, 1);
  g.fillTriangle(cx - 4.5 * s, feet - 25 * s, cx + 4.5 * s, feet - 25 * s, cx, feet - 19.5 * s);
  g.fillStyle(0xe8695f, 1);
  g.fillCircle(cx, feet - 20.5 * s, 2.8 * s);
  // Head, then a hair cap that dips into a fringe — `HEAD_CENTER_UNITS`
  // above the feet line, `HEAD_RADIUS_UNITS` across, exactly what
  // `lifeLayout.ts`'s `HEAD_RADIUS`/`HEAD_CENTER_DY` measure.
  g.fillStyle(0xffe2cb, 1);
  g.fillCircle(cx, feet - HEAD_CENTER_UNITS * s, HEAD_RADIUS_UNITS * s);
  g.fillStyle(shade(color, 0.35), 1);
  g.slice(cx, feet - HEAD_CENTER_UNITS * s, HEAD_RADIUS_UNITS * s, Math.PI, 0, false);
  g.fillPath();
  // Eyes and a small smile.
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

/** The waiting ring's canvas, square so it turns about its own middle. */
const SPINNER_SIZE = 24;

/**
 * The ring that turns on a button while its write is in flight.
 *
 * Three quarters of a circle, not a whole one: the gap is the only thing that
 * makes the rotation readable. Drawn in 0x06121f — night ink, and once the
 * primary button's own label colour to match it. The day palette's primary
 * label is #5a4310 now; this stayed the older value, so the two have drifted
 * apart. Left as a value nobody has retuned, not corrected here — this is a
 * comment fix, not a colour change.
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

/** How heavy the ring's own stroke is, and the ink edge either side of it. */
const YOU_RING_STROKE = 3;
const YOU_RING_RIM = 1;
/** Stroke plus both rims: the whole ink band the ring paints. */
const YOU_RING_BAND = YOU_RING_STROKE + YOU_RING_RIM * 2;
/**
 * The ring's own square: the chip, with that band straddling its outline —
 * the ring *is* the chip's edge, redrawn in a seat's colour, rather than a
 * second outline standing off it.
 *
 * Standing off looked better and does not fit. An endpoint chip's edge sits
 * 29px from its centre and its neighbour's 22px from a centre 55.4px away,
 * leaving 4.4px of grass between the two — so a ring with any gap at all
 * paints onto one square or the other at four of the thirty stops (both
 * endpoints and both their neighbours). Riding the outline clears every
 * neighbour on every square by 1.9px or better.
 *
 * Exported for the same reason CHIP_PAD is: so a test can measure that
 * against the real `tileCenter` spacing instead of trusting the arithmetic
 * here by eye.
 */
export const YOU_RING_SIZE = CHIP_SIZE + YOU_RING_BAND;
/** Exactly the chip's own corner radius — the band rides its outline. */
const YOU_RING_RADIUS = CHIP_RADIUS;
/**
 * What `LifeScene` scales the ring by on スタート and ゴール, whose chips are
 * bigger than every square between them. Scaling also thickens the band,
 * which lands the path a hair inside those two chips' edges rather than on
 * them — 0.7px, under a band 3.9px wide, so it still straddles.
 */
export const YOU_RING_ENDPOINT_SCALE = (ENDPOINT_CHIP_SIZE + YOU_RING_BAND) / YOU_RING_SIZE;

/**
 * The ring drawn round the square this device's own pawn stands on.
 *
 * Four students in four blazers is not enough to find yourself with: the
 * seat colours only say who is who next to the status panel that names
 * them, and at a bend four pawns belonging to three different squares stand
 * in one huddle (see `SEAT_OFFSETS` in lifeLayout — cross-square overlap is
 * accepted there by design). So the board could not say which square was
 * yours; this is the one mark on it that does.
 *
 * One texture per seat, baked in that seat's own colour, exactly as
 * `drawPawn` bakes four students — not one white ring the scene tints.
 * `Phaser.AUTO` falls back to the Canvas renderer where WebGL is missing,
 * and that renderer ignores an Image's tint outright: a tinted ring would
 * come out white on the machines least able to spare a second look at the
 * board.
 *
 * The ink rim is what keeps it legible — the ring has to read over cream
 * chips, over the path ribbon and over five stages' worth of grass. Rimmed
 * on both sides, since the band straddles the chip's edge: its inside half
 * lies on the chip and its outside half on the backdrop.
 */
function drawYouRing(scene: Phaser.Scene, key: string, color: number): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const inset = YOU_RING_BAND / 2;
  const side = YOU_RING_SIZE - inset * 2;

  // `lifeChrome`'s DAY_INK, typed again rather than imported: that file
  // reads this one (cssColor, ensureRoundedRect), so importing it back
  // would close a cycle for a single colour.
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
    drawBadge(scene, badgeTexture(tier), theme.badge);
  }
  ensureRoundedRect(scene, tileTexture('start'), ENDPOINT_CHIP_SIZE, ENDPOINT_CHIP_SIZE, 17, {
    fill: 0x4cb87f,
    stroke: 0x3da06c,
  });
  ensureRoundedRect(scene, tileTexture('goal'), ENDPOINT_CHIP_SIZE, ENDPOINT_CHIP_SIZE, 17, {
    fill: 0xef6f8e,
    stroke: 0xd75a78,
  });
  // カードマス: cream like the tiers, ハートマス and 給料マス — CARD_THEME's
  // purple lives in the badge drawn below, not the chip itself. See
  // CARD_THEME.
  ensureRoundedRect(scene, tileTexture('card'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: CARD_THEME.fill,
    stroke: CARD_THEME.stroke,
  });
  drawBadge(scene, badgeTexture('card'), CARD_THEME.badge);
  // ハートマス: pink, the one hue left once the tiers, both endpoints, the
  // purple カードマス and the teal 給料マス have taken theirs. See HEART_THEME.
  ensureRoundedRect(scene, tileTexture('heart'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: HEART_THEME.fill,
    stroke: HEART_THEME.stroke,
  });
  drawBadge(scene, badgeTexture('heart'), HEART_THEME.badge);
  // 給料マス: teal, the last hue outside the tiers, both endpoints, the
  // purple カードマス and the pink ハートマス. See PAYDAY_THEME.
  ensureRoundedRect(scene, tileTexture('payday'), CHIP_SIZE, CHIP_SIZE, CHIP_RADIUS, {
    fill: PAYDAY_THEME.fill,
    stroke: PAYDAY_THEME.stroke,
  });
  drawBadge(scene, badgeTexture('payday'), PAYDAY_THEME.badge);
  PLAYER_COLORS.forEach((color, seat) => {
    drawPawn(scene, PAWN_TEXTURES[seat], color);
    drawYouRing(scene, YOU_RING_TEXTURES[seat], color);
  });
  drawGrains(scene);
  drawSpinner(scene);
}

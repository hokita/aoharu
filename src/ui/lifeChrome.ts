// The chrome both life scenes share: the five daytime scene palettes, the
// buttons, and the overlay entrance. Textures come from lifeTextures; this
// file is about placing them, so the lobby and the board keep one visual
// language.

import type Phaser from 'phaser';

import { HEIGHT, WIDTH } from '../gameConfig';
import { cssColor, ensureRoundedRect } from './lifeTextures';

/**
 * The day palette's ink — every scene's body text, in one value. Both
 * spellings (Phaser text styles want the `#rrggbb` string; fills, tints and
 * strokes want the packed number) derive from this one constant so retuning
 * it can never desync the two, the way `CARD_STRESS_WARN` and its bare
 * `0xd64545` twin once could in `LifeScene`.
 */
export const DAY_INK = 0x22406b;
export const DAY_INK_CSS = cssColor(DAY_INK);

/**
 * A muted secondary ink for a label sitting on a real, stable surface — a
 * panel or a button's own opaque fill — never a fill for anything itself.
 *
 * Retuned for the day palette: the old value (`#7f93b3`) was never touched
 * when the panels went from a dark theme to this one's near-white, unlike
 * GAIN/LOSS in `LifeScene`, whose own comments already say they were
 * darkened for exactly this reason. Measured, it sat at 2.90:1 against the
 * worst-case composited panel (see `playerColors.test.ts`) and 3.12:1 against
 * plain white — both well under the 4.5:1 a label has to clear. This value
 * clears both (4.59:1 and 4.94:1) with room to spare.
 *
 * Exported so both scenes read one value instead of each typing the same
 * literal — the exact duplication `CARD_STRESS_WARN_HEX`'s own comment in
 * `LifeScene` already warns against, just for a different constant.
 *
 * Not for a label that floats directly over this file's backdrop art with
 * nothing else behind it — sky, grass, a building wall vary by stage, and no
 * single ink held to a stable *panel* target can also clear 4.5:1 against
 * all five (darkening it enough to clear 社会人's own dusk-olive grass would
 * take it past black, erasing the "dim/secondary" weight the name is for).
 * `DIM_FLOAT_CSS` below is for that job instead — see its own comment.
 */
export const DIM_INK = 0x62718a;
export const DIM_INK_CSS = cssColor(DIM_INK);

/**
 * The stroke every splash of floating text wears — text drawn straight over
 * board art (grass, sky, a building) with no panel, scrim or shadow behind
 * it, so "4.5:1 against the background" is meaningless: the background
 * varies by stage and by where on the board the splash happens to land (see
 * `ACCENT_TEXT_CSS`'s and `DIM_INK_CSS`'s own comments in `LifeScene`/here —
 * both hit this exact wall trying to clear 社会人's grass with ink alone).
 *
 * A stroke sidesteps the problem instead of chasing it: it makes the
 * *stroke colour* the effective background, uniformly, on every side of
 * every glyph — unlike the one shadow already in this codebase
 * (`LifeLobbyScene`'s title, `setShadow(0,3,'#000',6)`), which only
 * darkens one side and, checked, was never actually load-bearing for
 * contrast there (that title's ink already cleared 4.5:1 against the
 * lobby's own sky without it). `BirdScene`'s reward screen goes further and
 * backs its text with a full gradient scrim, which is a real, working
 * precedent for "text over unpredictable game art" — but it is a second
 * `Graphics` object with its own bookkeeping, a heavier fit for the many
 * small, differently-positioned, second-or-two splashes this file has than
 * a text-style property is. A stroke is that same idea in the lightest
 * form this codebase already reaches for.
 *
 * Reuses the same near-black `LifeScene`'s `DIM_COLOR` already darkens
 * every overlay's scrim to, so a splash's outline and a modal's dim cannot
 * quietly drift into two different blacks.
 */
export const FLOAT_STROKE = 0x06121f;
export const FLOAT_STROKE_CSS = cssColor(FLOAT_STROKE);

/**
 * Stroke width for floating text, scaled to the text's own size — a 40px
 * splash title needs a heavier outline than a 15px label to read as the
 * same visual weight. One function so every floating site picks its
 * thickness the same way, rather than a hand-picked number per call site.
 */
export function floatStrokeWidth(fontSize: number): number {
  return Math.max(2, Math.round(fontSize * 0.11));
}

/**
 * A muted secondary ink for splash text that floats directly over board art
 * — paired with `FLOAT_STROKE_CSS`, which is what actually guarantees this
 * reads over any of the five stage palettes; the fill by itself is not
 * doing that work.
 *
 * Lighter than `DIM_INK_CSS` on purpose, not a mistake: a fill backed by a
 * dark stroke has to clear 4.5:1 against something close to *black*, which
 * takes far more luminance than clearing 4.5:1 against a near-white panel
 * does. `DIM_INK_CSS`'s own luminance (≈0.16) tops out at 4.24:1 against
 * pure black however dark the stroke goes — short of 4.5:1 no matter what,
 * the mirror image of `ACCENT_TEXT_CSS`'s own wall in `LifeScene`. This is
 * that second, lighter ink, existing for exactly that reason: the same
 * one-value-two-jobs shape `DIM_INK_CSS` itself was introduced to close,
 * just pointed the other way — needs to stay light, not dark. Its value is
 * the original, pre-fix `DIM` (`#7f93b3`): that was never the wrong ink for
 * this job, only for the panel job it was also being asked to do.
 */
export const DIM_FLOAT_CSS = '#7f93b3';

const TEXT_STYLE = { fontFamily: '"Zen Maru Gothic", sans-serif', color: DAY_INK_CSS };

/**
 * Where the sky meets the ground. The board band — 189–643, the endpoint
 * caps' half-height (CHIP_SIZE+14, from lifeTextures) out from the first and
 * last tile centres at y=218/614 — sits on grass beneath it, except スタート's
 * cap: its top (189) sits about 2.5px above the grass curve at x=44, which
 * only reaches y≈191.5 there. See drawGrass's own comment.
 */
const HORIZON = 205;

/** One stage's colours and which of the three scenes it stands in front of. */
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
  /** The cherry branch, or null on the stages that have none. */
  blossom: number | null;
  /** 社会人 only: a park in front of a skyline, not a schoolyard. */
  treesInFront?: true;
}

/** One per stage, in STAGE_NAMES order. */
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

/** Park–Miller LCG, seeded exactly as the backdrop used to seed its stars. */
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

/** Samples a quadratic Bezier — Graphics has fillPath/strokePath but no curve primitive. */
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

/**
 * The three scene builders below each draw one stage's building, and only
 * its building — sky, clouds, trees and grass are `drawBackdrop`'s job.
 * Distinctness is the whole point of this file: the school owns the flat
 * roof, the rectangular window grid and the clock tower; the campus owns
 * arched windows, four columns under a pediment, and a cupola. Neither
 * borrows from the other, on purpose — a recoloured twin would fail the
 * redesign this represents.
 */

function buildSchool(g: Phaser.GameObjects.Graphics, pal: ScenePalette, horizon: number): void {
  const bw = WIDTH * 0.46;
  const bh = horizon * 0.44;
  const bx = WIDTH * 0.5;
  const by = horizon - bh;

  // Flat-roofed block, base on the horizon.
  g.fillStyle(pal.wall, 1);
  g.fillRoundedRect(bx, by, bw, bh, WIDTH * 0.012);
  g.fillStyle(pal.roof, 1);
  g.fillRect(bx, by, bw, bh * 0.13);

  // Clock tower: rises above the block's own roofline, capped with a white face.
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

  // A rectangular window grid — never an arch; that belongs to the campus.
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

  // Low wings either side of a taller centre bay, all based on the horizon.
  g.fillStyle(pal.wall, 1);
  g.fillRect(bx, by + bh * 0.16, bw, bh * 0.84);
  g.fillStyle(pal.roof, 1);
  g.fillRect(bx, by + bh * 0.16, bw, bh * 0.1);

  const cw = bw * 0.38;
  const cx0 = bx + (bw - cw) / 2;
  g.fillStyle(pal.wall, 1);
  g.fillRect(cx0, by, cw, bh);

  // Pediment over the entrance — the school has nothing triangular.
  g.fillStyle(pal.roof, 1);
  g.fillTriangle(cx0 - unit * 2, by, cx0 + cw / 2, by - bh * 0.24, cx0 + cw + unit * 2, by);

  // A short mast capped with a domed cupola, on the ridge above the pediment.
  const cupolaX = cx0 + cw / 2;
  const cupolaY = by - bh * 0.44;
  g.fillStyle(pal.wall, 1);
  g.fillRect(cupolaX - unit * 2, cupolaY, unit * 4, bh * 0.2);
  g.fillStyle(pal.roof, 1);
  g.fillEllipse(cupolaX, cupolaY, unit * 6, unit * 6.4);

  // Four columns across the entrance, under the pediment.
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

  // Arched windows down each wing — a rounded cap the school's grid never has.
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
    // Clamped: the last tower's own width would otherwise run 4px past the
    // canvas edge — the one shape the mockup's numbers did not keep on stage.
    const tw = Math.min(WIDTH * t.w, WIDTH - tx);
    const th = horizon * 0.86 * t.h;
    const ty = horizon - th;
    const alpha = t.back ? 0.5 : 1;

    g.fillStyle(t.back ? pal.roof : pal.wall, alpha);
    g.fillRect(tx, ty, tw, th);

    // A mast on the two tallest towers.
    if (t.h > 0.9) {
      g.fillStyle(pal.roof, alpha);
      g.fillRect(tx + tw / 2 - WIDTH * 0.0035, ty - horizon * 0.11, WIDTH * 0.007, horizon * 0.11);
    }
    if (t.back) return;

    // Lit windows: which ones are dark comes from the tower index, never the
    // LCG, so the skyline cannot flicker between renders of the same stage.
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

/** Soft stacked ellipses, seeded so they never drift between renders. */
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

/** A row of round-canopy trees along the horizon, seeded like the clouds. */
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

/**
 * A soft rise over the horizon, down to the bottom of the canvas.
 *
 * Both endpoints and the crest sit at HORIZON - 12 or higher, so by the
 * convex-hull property of a quadratic Bezier the whole curve stays at or
 * above HORIZON - 12 (y=193) — which lands on grass under most of the board
 * band (189–643) and is still far closer than the mockup's own asymmetric
 * curve (whose midpoint only reaches ~203). Not quite all of it, though:
 * that guarantee is a bound, not the curve's actual low point, and at x=44
 * the curve only reaches y≈191.5 — 2.5px short of 189, スタート's cap's own
 * top edge, so that one corner pokes into the sky. Known and accepted, not
 * fixed here: the geometry stays put, only the comment that used to claim
 * this was watertight got corrected.
 */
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

/** The cherry branch, upper-left — the season's signature, seeded like the rest. */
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
    // Clamped to the canvas: the mockup let a few petals drift past the
    // left/top edge, which this file's own "nothing off-canvas" rule forbids.
    const px = Math.max(r, WIDTH * (rand() * 0.36 - 0.01));
    const py = Math.max(r, HEIGHT * (rand() * 0.055));
    g.fillCircle(px, py, r);
  }
}

/**
 * The scene behind the board: a sky gradient, seeded clouds, a tree line,
 * this stage's building, grass, and — on the three high-school stages — a
 * cherry blossom branch. `stage` indexes SCENES, one entry per STAGE_NAMES;
 * LifeLobbyScene always passes 0, and LifeScene rebuilds this in paintStage
 * whenever the walked stage changes, exactly as it rebuilds boardLayer.
 *
 * Seeded, never Math.random: clouds and tree placement share one Park–Miller
 * LCG seeded exactly as the old starfield seeded it, and the city's lit
 * windows are chosen from the tower index rather than the LCG. Both exist so
 * drawing the same stage twice produces the same call sequence.
 */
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

// Exported alongside BUTTON_LABEL_CSS so a contrast test can read each
// label's real fill straight from here rather than a copy of its number
// that could drift.
export const BUTTON_STYLE: Record<ButtonVariant, Parameters<typeof ensureRoundedRect>[5]> = {
  primary: { fill: 0xf7c948, stroke: 0xe0a92b },
  ghost: { fill: 0xffffff, stroke: 0xb8d9f7 },
  rest: { fill: 0xffffff, stroke: 0xcfe8bd },
  disabled: { fill: 0xe4e9f0, raised: false },
};

/**
 * `ghost` and `rest` are labels on an opaque white fill (see BUTTON_STYLE):
 * measured, the old values sat at 4.42:1 and 4.04:1 against it, both under
 * 4.5:1. Darkened, same hue, to 4.93:1 and 5.31:1. `primary`, on its own
 * gold fill, already clears 4.5:1 (5.97:1) and is untouched.
 *
 * `disabled` sits at 1.68:1 against its own pale fill and is left that way:
 * an inactive control's label is exempt from WCAG 1.4.3, and darkening it
 * to 4.5:1 would make a dead button read as live. Flagged, not fixed — see
 * the sweep report.
 */
export const BUTTON_LABEL_CSS: Record<ButtonVariant, string> = {
  primary: '#5a4310',
  ghost: '#4573a6',
  rest: '#50753e',
  disabled: '#a7b6cd',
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

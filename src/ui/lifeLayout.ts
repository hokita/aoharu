// Geometry for the game board. Pure on purpose, like menuLayout: the scene
// has to place STAGE_LENGTH squares on a serpentine, and that arithmetic is
// worth testing without a Phaser canvas in the room.
//
// The path is built once at module load: eight waypoints, quadratic fillets
// at the corners, sampled densely, then cut into STAGE_LENGTH points of equal
// arc length. Equal arc length is the point — a token that moves three
// squares travels the same distance wherever it is, corners included.

import { STAGE_LENGTH } from '../core/life/board';
import { WIDTH } from '../gameConfig';

interface Point {
  x: number;
  y: number;
}

interface Slot extends Point {
  /** The tangent at this point, for the chip's rotation. */
  angle: number;
}

/**
 * A hand-tuned nominal for the spacing between stops — not a measured one.
 * Equal arc length only holds the *cumulative* distance walked constant; the
 * chord between two adjacent centres still varies with how a corner fillet
 * falls between them, and measures 51.46–55.39px across a stage, not exactly
 * 54. lifeTextures derives CHIP_SIZE from this nominal value.
 */
export const TILE_SIZE = 54;

/**
 * The pawn's own on-screen size — its real collision shape, not a separate
 * "how far apart tokens must sit" number invented on its own. `lifeTextures`
 * draws every pawn at exactly this size (and `drawPawn`'s own proportions —
 * see `PAWN_SCALE` below — scale with it), so the shape this file reasons
 * about and the shape actually painted to the canvas can never drift apart.
 *
 * FIX G replaced this file's `TOKEN_RADIUS` (a single scalar, i.e. a circle)
 * with the pawn's real width and height, because the pawn was never a
 * circle: it is 21×38 at FIX F's size, nearly twice as tall as wide, and
 * every clearance check that compared a *distance* against `2×TOKEN_RADIUS`
 * was quietly modelling a disc that would clear a neighbour edge-on but
 * collide with one it approached broadside — which is exactly what FIX F's
 * own "same-square" and "global separation" tests missed (see FIX G's own
 * report for the sweep: 76 same-square overlaps nobody could see, 12
 * cross-square ones the circle math called "clear" at up to −16px). A width
 * and a height are the right primitive for a rectangle; a radius never was.
 *
 * FIX G also shrinks the pawn itself, from FIX F's 21×38 to 15×27: proved by
 * exhaustive search (see the report) that *no* offset/cluster geometry at
 * 21×38 clears both of FIX G's rules (strict cross-square separation, and
 * same-square head visibility) at once — the pawn was still too big for
 * this board's ~54px spacing once measured correctly. 15 is 21 rescaled by
 * 15:21 ≈ 0.714; 27 keeps the exact 1.8× (54:30) height:width ratio FIX F
 * introduced (15 × 1.8 = 27 exactly, no rounding needed).
 */
export const PAWN_WIDTH = 15;
/** See `PAWN_WIDTH`'s own comment for the ratio this preserves. */
export const PAWN_HEIGHT = Math.round(PAWN_WIDTH * 1.8);

/**
 * `drawPawn` (in `lifeTextures.ts`) draws roughly 25 hand-tuned measurements,
 * every one of them that literal multiplied by this scale — so a pawn
 * narrower or wider than the 30px width those literals were originally
 * tuned against carries every proportion with it. The four below are the
 * ones this file's clearance math needs, pulled out here (not re-typed a
 * second time in `lifeTextures.ts`) so drawPawn and the geometry below can
 * never quietly disagree about where the head is.
 */
export const PAWN_SCALE = PAWN_WIDTH / 30;
/** `drawPawn`'s head radius — and, by the same brushstroke, the blazer's
 *  shoulder half-width; both are drawn with this one number. */
export const HEAD_RADIUS_UNITS = 10.5;
/** `drawPawn`'s head centre, this many units above the feet line. */
export const HEAD_CENTER_UNITS = 33;
/** `drawPawn`'s blazer apex (the neckline) — the topmost point of the torso
 *  silhouette that isn't the head — this many units above the feet line. */
export const NECKLINE_UNITS = 26;
/** `drawPawn`'s feet, this many units above the canvas's own bottom edge. */
export const FEET_UNITS = 9;
/**
 * The pawn image's display anchor (`Image.setOrigin`, set once in
 * `LifeScene`): the token stands on its spot rather than being centred over
 * it, so the base — not the head — marks the corner it holds. Exported so
 * `LifeScene` reads this pair instead of a second, hand-typed `0.5, 0.78`,
 * and so the head/body geometry below can convert `drawPawn`'s canvas-local
 * coordinates into the same anchor-relative frame `tokenCenter` returns.
 */
export const PAWN_ORIGIN_X = 0.5;
export const PAWN_ORIGIN_Y = 0.78;

const FEET_LOCAL_Y = PAWN_HEIGHT - FEET_UNITS * PAWN_SCALE;
const ANCHOR_LOCAL_Y = PAWN_ORIGIN_Y * PAWN_HEIGHT;

/**
 * The head's real extent, as drawn — a circle, not a guess. Used by the
 * same-square "head visibility" rule in `tokenCenter`'s own tests: the
 * thing a cluster must never fully hide.
 */
export const HEAD_RADIUS = HEAD_RADIUS_UNITS * PAWN_SCALE;
/** The head's centre, relative to `tokenCenter`'s own (x, y) — negative,
 *  since the head sits above the anchor. */
export const HEAD_CENTER_DY = FEET_LOCAL_Y - HEAD_CENTER_UNITS * PAWN_SCALE - ANCHOR_LOCAL_Y;

/**
 * The torso's real extent below the neckline — the shape that can occlude a
 * *different* pawn's head. Conservative on purpose: full width from the
 * shoulder line down to the canvas's own bottom edge (blazer, legs and
 * shadow all included), even though the true opaque silhouette narrows in
 * places within that box.
 */
export const BODY_HALF_WIDTH = HEAD_RADIUS_UNITS * PAWN_SCALE;
const BODY_TOP_DY = FEET_LOCAL_Y - NECKLINE_UNITS * PAWN_SCALE - ANCHOR_LOCAL_Y;
const BODY_BOTTOM_DY = PAWN_HEIGHT - ANCHOR_LOCAL_Y;
export const BODY_CENTER_DY = (BODY_TOP_DY + BODY_BOTTOM_DY) / 2;
export const BODY_HALF_HEIGHT = (BODY_BOTTOM_DY - BODY_TOP_DY) / 2;

/**
 * Four rows, left to right and back. An even row count means the path ends
 * on the side it began, so ゴール sits bottom-left: 30 stops do not fit three
 * rows without shrinking every chip below the size its icon needs.
 */
const WAYPOINTS: Point[] = [
  { x: 44, y: 218 },
  { x: 376, y: 218 },
  { x: 376, y: 350 },
  { x: 44, y: 350 },
  { x: 44, y: 482 },
  { x: 376, y: 482 },
  { x: 376, y: 614 },
  { x: 44, y: 614 },
];

/** Corner radius. Must not exceed half the shortest run (the 132px drops). */
const CORNER = 52;
/** How finely the curve is sampled before it is measured, in pixels. */
const STEP = 2;

/**
 * Sample the serpentine: straight runs joined by quadratic fillets.
 *
 * A quadratic Bézier stays inside the triangle of its three points, so —
 * unlike a spline through the same waypoints — this can never bulge past a
 * corner. That matters: the waypoints already sit 44px from the canvas edge,
 * and a spline's overshoot put chips off the screen.
 */
function samplePath(points: Point[]): Point[] {
  const out: Point[] = [{ ...points[0] }];
  const push = (x: number, y: number): void => {
    const last = out[out.length - 1];
    if (Math.hypot(x - last.x, y - last.y) > 0.01) out.push({ x, y });
  };
  const unit = (a: Point, b: Point) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len, len };
  };
  const runTo = (target: Point): void => {
    const from = out[out.length - 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(target.x - from.x, target.y - from.y) / STEP));
    for (let k = 1; k <= steps; k++) {
      push(from.x + (target.x - from.x) * (k / steps), from.y + (target.y - from.y) * (k / steps));
    }
  };

  for (let i = 1; i < points.length - 1; i++) {
    const into = unit(points[i - 1], points[i]);
    const outOf = unit(points[i], points[i + 1]);
    const r = Math.min(CORNER, into.len / 2, outOf.len / 2);
    const a = { x: points[i].x - into.x * r, y: points[i].y - into.y * r };
    const b = { x: points[i].x + outOf.x * r, y: points[i].y + outOf.y * r };

    runTo(a);

    const arc = Math.max(6, Math.ceil((r * 1.6) / STEP));
    for (let k = 1; k <= arc; k++) {
      const t = k / arc;
      const mt = 1 - t;
      push(
        mt * mt * a.x + 2 * mt * t * points[i].x + t * t * b.x,
        mt * mt * a.y + 2 * mt * t * points[i].y + t * t * b.y,
      );
    }
  }

  runTo(points[points.length - 1]);
  return out;
}

/** Cut a sampled path into `count` points of equal arc length. */
function equalSteps(samples: Point[], count: number): Slot[] {
  const cumulative = [0];
  for (let i = 1; i < samples.length; i++) {
    cumulative.push(
      cumulative[i - 1] +
        Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y),
    );
  }

  const total = cumulative[cumulative.length - 1];
  const slots: Slot[] = [];
  let at = 0;

  for (let k = 0; k < count; k++) {
    const want = (total * k) / (count - 1);
    while (at < cumulative.length - 2 && cumulative[at + 1] < want) at++;
    const span = cumulative[at + 1] - cumulative[at] || 1;
    const f = (want - cumulative[at]) / span;
    const a = samples[at];
    const b = samples[at + 1];
    slots.push({
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    });
  }

  return slots;
}

const SLOTS = equalSteps(samplePath(WAYPOINTS), STAGE_LENGTH);

/** Centre of the nth square. */
export function tileCenter(index: number): Point {
  const { x, y } = SLOTS[index];
  return { x, y };
}

/** Which way the path runs through the nth square, as a rotation. */
export function tileAngle(index: number): number {
  return SLOTS[index].angle;
}

/**
 * A shared perpendicular shift applied to every seat's own `across` below,
 * before folding to whichever side of the path fits. Not "distance to clear
 * the tile's icon" any more (see `PAWN_WIDTH`'s own comment) — just one more
 * knob the FIX G sweep turned alongside `SEAT_OFFSETS`.
 */
const TOKEN_OFFSET = 4.5;

/**
 * Each seat's spot within the cluster, in path-local coordinates — `along`
 * the direction of travel, `across` it — added to `TOKEN_OFFSET` before
 * rotating into world space by the square's own `angle` (see `tokenCenter`).
 *
 * Not a 2×2 grid any more. FIX F's cluster was a rectangle (`±CLUSTER` on
 * both axes for every seat) because a rectangle is what "four seats, two
 * along the path and two across it" suggests — but FIX G needed two
 * *different* rules at once (strict cross-square separation; same-square
 * *head* visibility, not full separation) that a single shared `CLUSTER`
 * radius cannot satisfy simultaneously at any pawn size this board's
 * spacing allows (proved by exhaustive search over `TOKEN_OFFSET × CLUSTER`,
 * both symmetric and independently-scaled per axis — see the report). What
 * *does* work, found by the same search freed to place all four seats
 * independently: two seats (1, 2) spread wide across the path, near-level
 * with the tile centre along it; the other two (0, 3) spread along the
 * path, offset only a little across it, biased toward seat 2's side so
 * every pairwise head check clears with margin rather than exactly zero.
 * Seat order matters here — seats are drawn in index order in `LifeScene`
 * (`this.tokens[0]` first, `this.tokens[3]` last, same z-depth), so a
 * *higher*-numbered seat visually sits in front of a lower one at the same
 * square; the numbers below were swept against that specific stacking, not
 * an arbitrary one.
 */
const SEAT_OFFSETS: { along: number; across: number }[] = [
  { along: -15.0, across: -4.5 },
  { along: -2.0, across: 16.0 },
  { along: -2.0, across: -16.0 },
  { along: 11.0, across: -6.5 },
];
/** The cluster's own reach perpendicular to the path — the widest any one
 *  seat sits from the path, before `TOKEN_OFFSET` — used below to decide
 *  which side of the path the whole cluster fits on. */
const MAX_ACROSS = Math.max(...SEAT_OFFSETS.map((seat) => Math.abs(seat.across)));
/** How close to the canvas edge a token may sit before it folds back. */
const EDGE = PAWN_WIDTH / 2 + 8;

/**
 * Where player `seat`'s token sits on square `index`.
 *
 * FIX G's cluster (see `SEAT_OFFSETS`'s own comment) satisfies two rules,
 * not one — because one rule alone is geometrically impossible for a pawn
 * this size on this board (see the report):
 *
 * - **Different squares: strict.** No two tokens on different squares may
 *   have overlapping `PAWN_WIDTH × PAWN_HEIGHT` bounding boxes, anywhere on
 *   the board. Two players on different stops reading as one figure is the
 *   failure that actually misleads a player about where anyone is.
 * - **Same square: heads stay visible.** Four tokens on one stop are
 *   allowed to overlap — normal for a board game, and the approved mockup
 *   already draws characters standing on their tiles, not clear of them —
 *   but no seat's head (see `HEAD_RADIUS`/`HEAD_CENTER_DY`) may sit fully
 *   behind a different seat's torso (`BODY_HALF_WIDTH`/`BODY_CENTER_DY`/
 *   `BODY_HALF_HEIGHT`). A cluster of bodies reads as a crowd; a hidden head
 *   reads as a missing player.
 *
 * Both are checked, every index × every seat pair, in `lifeLayout.test.ts` —
 * not modelled as circles: FIX F's own same-square and cross-square tests
 * used `2×TOKEN_RADIUS` (a distance-between-centres check, i.e. a disc),
 * which is why 76 same-square overlaps and 12 cross-square ones — one at
 * −16px — passed unnoticed for a 21×38 pawn that was never a disc. Measure
 * the shapes as they actually are.
 *
 * A side that would put the token off the canvas folds to the other one —
 * on the vertical runs the outward side is off-screen entirely.
 */
export function tokenCenter(index: number, seat: number): Point {
  const { x, y, angle } = SLOTS[index];
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  const { along, across } = SEAT_OFFSETS[seat];

  // Which side of the path the cluster sits on: the one that fits. Measured
  // at the cluster's outermost corner, so the whole cluster is on the
  // canvas or none of it is.
  const reach = x + nx * (TOKEN_OFFSET + MAX_ACROSS);
  const side = reach < EDGE || reach > WIDTH - EDGE ? -1 : 1;

  return {
    x: x + nx * (TOKEN_OFFSET + across) * side + Math.cos(angle) * along,
    y: y + ny * (TOKEN_OFFSET + across) * side + Math.sin(angle) * along,
  };
}

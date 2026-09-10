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
 * A width and a height, not a radius: earlier history here (FIX G) modelled
 * the pawn as a circle (`TOKEN_RADIUS`) and paid for it — the pawn is
 * nearly twice as tall as wide, and a circle clears a neighbour edge-on
 * exactly as readily as one approached broadside, which is backwards for a
 * rectangle. `TOKEN_RADIUS` is retired for good; every clearance rule below
 * derives from this box.
 *
 * FIX F/FIX G shrank this twice chasing strict non-overlap — 30×54 → 21×38
 * → 15×27 — because at this board's ~54px spacing, a 30-wide pawn cannot
 * be kept fully clear of a neighbouring square's pawn at every bend. The
 * owner reviewed the rendered (shrunk) board and ruled the other way:
 * legible, correctly-proportioned characters matter more than guaranteed
 * cross-square separation, and the pawn is restored to 30×54 — its
 * originally-approved size, and the size `lifeChrome`'s lobby seats (0.9
 * scale) and status rows (0.8 scale) were themselves tuned against, before
 * either shrink. Overlap between two different squares' pawns near a bend
 * is accepted, not fixed away by shrinking the sprite a third time — see
 * `tokenCenter`'s own comment for what changed instead: the *same-square*
 * head-visibility rule stays a strict pass/fail, and the *cross-square*
 * rule becomes best-effort, tuned to the least-bad offsets found, with the
 * resulting worst case recorded as a floor in `lifeLayout.test.ts` so it
 * can't silently get worse.
 */
export const PAWN_WIDTH = 30;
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
 * before folding to whichever side of the path fits.
 *
 * Zero: at the restored 30×54 pawn size, offsetting the whole cluster
 * further out doesn't help either rule (see `SEAT_OFFSETS`'s own comment)
 * — the search that produced the numbers below found the best worst-case
 * cross-square clearance with the cluster centred on the tile, every seat's
 * own `along`/`across` doing all the work.
 */
const TOKEN_OFFSET = 0;

/**
 * Each seat's spot within the cluster, in path-local coordinates — `along`
 * the direction of travel, `across` it — added to `TOKEN_OFFSET` before
 * rotating into world space by the square's own `angle` (see `tokenCenter`).
 *
 * Restored to the pawn's original 30×54 size (see `PAWN_WIDTH`'s own
 * comment) — the owner's ruling, not a review finding: legible characters
 * over guaranteed non-overlap. A 30-wide pawn cannot be kept clear of a
 * different square's pawn at every bend on this board's ~54px spacing —
 * exhaustively re-confirmed for this size specifically, the same way FIX
 * G confirmed it for the pawn it shrank to — so `tokenCenter` below now
 * enforces two *different*-strength rules, not one:
 *
 * - **Same square: still strict.** No seat's head may sit fully behind a
 *   different seat's torso. This did not get any easier to satisfy than
 *   it was for the smaller pawn, but the board doesn't need it to: it's a
 *   same-square check, and the search below still clears it with margin.
 * - **Different squares: best-effort.** No longer "must never overlap" —
 *   that's impossible at this size — but "chosen to minimise how badly
 *   they can". The numbers below are the result of a search (annealing,
 *   many random restarts, hundreds of thousands of trial placements) that
 *   maximises the worst-case cross-square clearance subject to the
 *   same-square rule still holding: found ceiling ≈ −25px (that is, in the
 *   worst case at a bend, two different-square pawns' boxes overlap by
 *   about 25px — the search converged to this same neighbourhood, ±1px,
 *   from dozens of independent random restarts, so this is a real ceiling
 *   for a 30-wide pawn on this spacing, not a search artifact). Recorded
 *   as a floor in `lifeLayout.test.ts` so a future change can't quietly
 *   make it worse without the test catching it.
 *
 * Seat order matters here — seats are drawn in index order in `LifeScene`
 * (`this.tokens[0]` first, `this.tokens[3]` last, same z-depth), so a
 * *higher*-numbered seat visually sits in front of a lower one at the same
 * square; the numbers below were swept against that specific stacking, not
 * an arbitrary one.
 */
const SEAT_OFFSETS: { along: number; across: number }[] = [
  { along: -25.0, across: 4.0 },
  { along: 2.5, across: -27.0 },
  { along: -2.5, across: 27.0 },
  { along: 25.0, across: -7.0 },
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
 * Two rules, of different strength (see `SEAT_OFFSETS`'s own comment for
 * why they can't both be strict at this pawn size):
 *
 * - **Same square: strict.** Four tokens on one stop are allowed to
 *   overlap — normal for a board game, and the approved mockup already
 *   draws characters standing on their tiles, not clear of them — but no
 *   seat's head (see `HEAD_RADIUS`/`HEAD_CENTER_DY`) may sit fully behind a
 *   different seat's torso (`BODY_HALF_WIDTH`/`BODY_CENTER_DY`/
 *   `BODY_HALF_HEIGHT`). A cluster of bodies reads as a crowd; a hidden head
 *   reads as a missing player. Checked as a hard pass/fail, every square,
 *   in `lifeLayout.test.ts`.
 * - **Different squares: best-effort.** A 30×54 pawn cannot be kept fully
 *   clear of a neighbouring square's pawn at every bend on this board's
 *   ~54px spacing — accepted by the owner, not fixed by shrinking the
 *   sprite again. `SEAT_OFFSETS` was chosen to *maximise* the worst-case
 *   clearance rather than guarantee it; `lifeLayout.test.ts` records that
 *   worst case as a floor, so it can be tracked and can't silently regress,
 *   without pretending the overlap is gone.
 *
 * Measured as real `PAWN_WIDTH × PAWN_HEIGHT` boxes, not circles — a circle
 * clears a neighbour approached edge-on exactly as readily as one
 * approached broadside, which is backwards for a pawn nearly twice as tall
 * as wide, and is why an earlier, circle-based version of this same check
 * (see `PAWN_WIDTH`'s own comment) passed overlaps it should have caught.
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

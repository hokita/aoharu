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
 * Half the pawn's own on-screen width — the pawn's real collision size, not
 * a separate "how far apart tokens must sit" number invented on its own.
 * `lifeTextures.ts` derives its `PAWN_WIDTH` (and, via a fixed aspect ratio,
 * `PAWN_HEIGHT`) from this exact value, so the two can never drift apart the
 * way a hand-typed pawn size and a hand-typed clearance number once could.
 *
 * Was 15 (a 30px pawn) before this redesign — sized against the *pre-branch*
 * pawn (34×42) and the *pre-branch* tile (88px), a ratio (34:88 ≈ 0.39) that
 * nobody re-checked against either number once both moved: the tile shrank
 * to a 44px chip with ~54px spacing (`TILE_SIZE` above) in one task, and the
 * pawn grew to 30×54 in another (fixing a clipped head), landing at 0.68 of
 * the tile's width and 1.23 of its height — a pawn wider *and* taller,
 * relative to its own square, than it had ever been. Clearing the tile's own
 * icon needed more offset than the ~54px gap to a neighbour could survive at
 * that size; no cluster geometry could satisfy both at once (see the sweep
 * report for the exhaustive search that confirmed it, and `tokenCenter`'s
 * own comment for what replaced the offset that used to chase it).
 *
 * 10.5 rescales the pawn by the *pre-branch* ratio (34:88 ≈ 0.39) applied to
 * the *current* `TILE_SIZE` (54): 0.39 × 54 ≈ 20.9, so a 21px-wide pawn —
 * this constant is half that. `lifeTextures.ts` keeps the same 54:30 (1.8×)
 * height:width ratio the taller pawn used, uniformly scaled down, so the fix
 * for the clipped head is preserved, not undone.
 */
export const TOKEN_RADIUS = 10.5;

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
 * Distance from a square's centre out to the token cluster's centre.
 *
 * Was 36 — sized to clear the tile's own icon (the rule the comment below
 * used to state), which no longer applies: see `tokenCenter`'s own comment.
 * Kept small and near-zero on purpose now, so the cluster sits close enough
 * to its own square that a neighbour 51–55px away (see `TILE_SIZE`'s own
 * comment) is never in serious contention — near-`tileCenter`, not offset
 * far enough to fight a neighbouring square for the same air.
 */
const TOKEN_OFFSET = 1;
/**
 * Half the pitch of the 2x2 cluster the four seats sit in.
 *
 * Was 18 (with `TOKEN_OFFSET` 36 and the old, larger `TOKEN_RADIUS` 15) —
 * retuned alongside `TOKEN_OFFSET` for the smaller pawn (see
 * `TOKEN_RADIUS`'s own comment): 11 is the exact peak of an exhaustive sweep
 * over `TOKEN_OFFSET` × `CLUSTER` (0.02–0.5 steps) for the smallest pawn
 * this board can support — every other combination measured strictly worse,
 * confirmed by testing on both sides of it. It clears same-square separation
 * (2×`CLUSTER` = 22, just over the 21px `2*TOKEN_RADIUS` floor) and the
 * cross-square global minimum (21.93px, the same floor, at square 13↔14 —
 * see the sweep report) — both real but thin margins, not "room to spare"
 * the way the old cluster's were: this is the ceiling this board's ~54px
 * spacing allows for a 21px-wide pawn, not a comfortable middle of a range.
 */
const CLUSTER = 11;
/** How close to the canvas edge a token may sit before it folds back. */
const EDGE = TOKEN_RADIUS + 8;

/**
 * Where player `seat`'s token sits on square `index`.
 *
 * Offset perpendicular to the path, still — but barely (`TOKEN_OFFSET` is
 * now 1, not 36): the pawn no longer needs to clear the tile's own icon.
 * That rule, and the perpendicular-clearance test that encoded it, existed
 * because pawns once sat *on* the icon and got fixed once; forcing the
 * pawn away from the icon at this board's spacing is what made keeping
 * every square's four tokens apart *and* every neighbouring square's tokens
 * apart mathematically impossible at once (proved by exhaustive sweep, not
 * assumed — see the sweep report), because the offset that cleared the icon
 * ate into the ~54px a neighbour needed. A pawn scaled to the chip
 * (`TOKEN_RADIUS`'s own comment) removed that fight instead of trying to
 * win it: every seat now sits close to its own `tileCenter`, small enough
 * that separation from a *different* square's cluster falls out of the
 * ~54px spacing between squares almost for free, rather than being
 * engineered offset by offset. An occupied square's icon may now sit under
 * a token — accepted, not a regression: at most four of thirty squares are
 * ever occupied, the event popup already says what a square did, and the
 * approved mockup this board follows has its characters standing on the
 * tiles, not clear of them.
 *
 * Four players sharing a square still have to read as four tokens, not one
 * blob — seat parity still picks the side and seat pairs still stagger
 * along the path, exactly as before, just over a much smaller cluster.
 *
 * A side that would put the token off the canvas folds to the other one —
 * on the vertical runs the outward side is off-screen entirely. At today's
 * offset/cluster this never actually triggers (the whole cluster's reach
 * never approaches the canvas edge), but it costs nothing to keep as a
 * guard against a future path or size change putting a square close enough
 * to an edge that it would.
 */
export function tokenCenter(index: number, seat: number): Point {
  const { x, y, angle } = SLOTS[index];
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  // All four seats sit on ONE side of the path, in a 2x2 cluster: two along
  // it, two across it. Splitting them across both sides looks tidier but
  // cannot survive the vertical runs, where one side is off the canvas
  // entirely — a seat folded to the surviving side lands exactly on top of
  // whichever seat was already there.
  const along = seat < 2 ? -CLUSTER : CLUSTER;
  const across = seat % 2 === 0 ? -CLUSTER : CLUSTER;

  // Which side of the path the cluster sits on: the one that fits. Measured
  // at the cluster's outermost corner, so the whole 2x2 is on the canvas or
  // none of it is.
  const reach = x + nx * (TOKEN_OFFSET + CLUSTER);
  const side = reach < EDGE || reach > WIDTH - EDGE ? -1 : 1;

  return {
    x: x + nx * (TOKEN_OFFSET + across) * side + Math.cos(angle) * along,
    y: y + ny * (TOKEN_OFFSET + across) * side + Math.sin(angle) * along,
  };
}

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

/** Spacing between stops. lifeTextures derives CHIP_SIZE from it. */
export const TILE_SIZE = 54;
export const TOKEN_RADIUS = 15;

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

/** Distance from a square's centre out to the token cluster's centre. */
const TOKEN_OFFSET = 36;
/** Half the pitch of the 2x2 cluster the four seats sit in. */
const CLUSTER = 18;
/** How close to the canvas edge a token may sit before it folds back. */
const EDGE = TOKEN_RADIUS + 8;

/**
 * Where player `seat`'s token sits on square `index`.
 *
 * Offset perpendicular to the path rather than at the centre, for two
 * reasons: a token in the middle covers the icon, which is the only thing a
 * square says; and four players sharing a square have to read as four tokens,
 * not one blob. Seat parity picks the side and seat pairs stagger along the
 * path, so all four land apart.
 *
 * A side that would put the token off the canvas folds to the other one —
 * on the vertical runs the outward side is off-screen entirely.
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
  //
  // The cluster's four corners are 2*CLUSTER apart edge-on and more
  // diagonally, which clears 2*TOKEN_RADIUS with room to spare.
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

/** Midpoint of the gap between square `index` and `index + 1`. */
export function connectorCenter(index: number): Point {
  const a = SLOTS[index];
  const b = SLOTS[index + 1];

  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Which way the path runs through that gap, as a rotation for the arrow. */
export function connectorAngle(index: number): number {
  const a = SLOTS[index];
  const b = SLOTS[index + 1];

  return Math.atan2(b.y - a.y, b.x - a.x);
}

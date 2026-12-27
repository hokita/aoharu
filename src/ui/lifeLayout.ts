import { STAGE_LENGTH } from '../core/life/board';
import { WIDTH } from '../gameConfig';

export interface Point {
  x: number;
  y: number;
}

interface Slot extends Point {
  angle: number;
}

export const TILE_SIZE = 54;

export const PAWN_WIDTH = 30;
export const PAWN_HEIGHT = Math.round(PAWN_WIDTH * 1.8);

export const PAWN_SCALE = PAWN_WIDTH / 30;
export const HEAD_RADIUS_UNITS = 10.5;
export const HEAD_CENTER_UNITS = 33;
export const NECKLINE_UNITS = 26;
export const FEET_UNITS = 9;
export const PAWN_ORIGIN_X = 0.5;
export const PAWN_ORIGIN_Y = 0.78;

const FEET_LOCAL_Y = PAWN_HEIGHT - FEET_UNITS * PAWN_SCALE;
const ANCHOR_LOCAL_Y = PAWN_ORIGIN_Y * PAWN_HEIGHT;

export const HEAD_RADIUS = HEAD_RADIUS_UNITS * PAWN_SCALE;
export const HEAD_CENTER_DY = FEET_LOCAL_Y - HEAD_CENTER_UNITS * PAWN_SCALE - ANCHOR_LOCAL_Y;

export const BODY_HALF_WIDTH = HEAD_RADIUS_UNITS * PAWN_SCALE;
const BODY_TOP_DY = FEET_LOCAL_Y - NECKLINE_UNITS * PAWN_SCALE - ANCHOR_LOCAL_Y;
const BODY_BOTTOM_DY = PAWN_HEIGHT - ANCHOR_LOCAL_Y;
export const BODY_CENTER_DY = (BODY_TOP_DY + BODY_BOTTOM_DY) / 2;
export const BODY_HALF_HEIGHT = (BODY_BOTTOM_DY - BODY_TOP_DY) / 2;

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

const CORNER = 52;
const STEP = 2;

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

export function tileCenter(index: number): Point {
  const { x, y } = SLOTS[index];
  return { x, y };
}

export function tileAngle(index: number): number {
  return SLOTS[index].angle;
}

const TOKEN_OFFSET = 0;

const SEAT_OFFSETS: { along: number; across: number }[] = [
  { along: -25.0, across: 4.0 },
  { along: 2.5, across: -27.0 },
  { along: -2.5, across: 27.0 },
  { along: 25.0, across: -7.0 },
];
const MAX_ACROSS = Math.max(...SEAT_OFFSETS.map((seat) => Math.abs(seat.across)));
const EDGE = PAWN_WIDTH / 2 + 8;

export function tokenCenter(index: number, seat: number): Point {
  const { x, y, angle } = SLOTS[index];
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  const { along, across } = SEAT_OFFSETS[seat];

  const reach = x + nx * (TOKEN_OFFSET + MAX_ACROSS);
  const side = reach < EDGE || reach > WIDTH - EDGE ? -1 : 1;

  return {
    x: x + nx * (TOKEN_OFFSET + across) * side + Math.cos(angle) * along,
    y: y + ny * (TOKEN_OFFSET + across) * side + Math.sin(angle) * along,
  };
}

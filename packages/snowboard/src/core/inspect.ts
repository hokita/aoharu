export const ORBIT = { minDistance: 0.45, maxDistance: 8, maxPolarAngle: 1.7 };

export const FOCUS_PARTS = ['body', 'face', 'hands', 'boots'] as const;

export type FocusPart = (typeof FOCUS_PARTS)[number];

export function focusChoices({
  meshy,
  ready,
}: {
  meshy: boolean;
  ready: boolean;
}): readonly FocusPart[] {
  return meshy && ready ? FOCUS_PARTS : [];
}

export const FOCUS_DISTANCE: Record<Exclude<FocusPart, 'body'>, number> = {
  face: 0.9,
  hands: 0.7,
  boots: 0.9,
};

export type Point = { x: number; y: number; z: number };

export type RiderPoints = {
  head: Point;
  faceFront: Point;
  chest: Point;
  hand: Point;
  feet: [Point, Point];
};

const HAND_LIFT = 0.4;
const BOOTS_MIN_RISE = 0.5;

export type View = { target: Point; position: Point };

export function autoRotates({
  reducedMotion,
  touched,
}: {
  reducedMotion: boolean;
  touched: boolean;
}): boolean {
  return !reducedMotion && !touched;
}

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

function unit(v: Point): Point {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function partTarget(part: Exclude<FocusPart, 'body'>, points: RiderPoints): Point {
  if (part === 'face') return points.head;
  if (part === 'hands') return points.hand;
  const [a, b] = points.feet;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

function partDirection(
  part: Exclude<FocusPart, 'body'>,
  points: RiderPoints,
  fromTarget: Point,
): Point {
  if (part === 'face') return unit({ ...sub(points.faceFront, points.head), y: 0 });
  if (part === 'hands') {
    const out = unit({ ...sub(points.hand, points.chest), y: 0 });
    return unit({ ...out, y: HAND_LIFT });
  }
  const side = unit({ ...fromTarget, y: 0 });
  return unit({ ...side, y: Math.max(BOOTS_MIN_RISE, unit(fromTarget).y) });
}

export function focusView(
  part: Exclude<FocusPart, 'body'>,
  points: RiderPoints,
  fromTarget: Point,
): View {
  const target = partTarget(part, points);
  const direction = partDirection(part, points, fromTarget);
  const distance = FOCUS_DISTANCE[part];
  return {
    target,
    position: {
      x: target.x + direction.x * distance,
      y: target.y + direction.y * distance,
      z: target.z + direction.z * distance,
    },
  };
}

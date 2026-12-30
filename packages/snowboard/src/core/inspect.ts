export const ORBIT = { minDistance: 0.45, maxDistance: 8, maxPolarAngle: 1.7 };

export const FOCUS_PARTS = ['body', 'face', 'hands', 'boots'] as const;

export type FocusPart = (typeof FOCUS_PARTS)[number];

export function focusChoices({ ready }: { ready: boolean }): readonly FocusPart[] {
  return ready ? FOCUS_PARTS : [];
}

export const FOCUS_DISTANCE: Record<Exclude<FocusPart, 'body'>, number> = {
  face: 0.9,
  hands: 0.8,
  boots: 1.1,
};

export type Point = { x: number; y: number; z: number };

export type RiderPoints = {
  head: Point;
  faceFront: Point;
  faceForward: Point;
  faceUp: Point;
  chest: Point;
  hand: Point;
  feet: [Point, Point];
};

export const FACE_LIFT = 0.09;
const HAND_LIFT = 0.3;
const HAND_FRONT = 0.6;
const BOOTS_RISE = 0.35;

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

export function focusTarget(part: Exclude<FocusPart, 'body'>, points: RiderPoints): Point {
  if (part === 'face') {
    const { head, faceUp } = points;
    return {
      x: head.x + faceUp.x * FACE_LIFT,
      y: head.y + faceUp.y * FACE_LIFT,
      z: head.z + faceUp.z * FACE_LIFT,
    };
  }
  if (part === 'hands') return points.hand;
  const [a, b] = points.feet;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

function partDirection(part: Exclude<FocusPart, 'body'>, points: RiderPoints): Point {
  if (part === 'face') return unit({ ...points.faceForward, y: 0 });
  const front = unit({ ...sub(points.faceFront, points.head), y: 0 });
  if (part === 'hands') {
    const out = unit({ ...sub(points.hand, points.chest), y: 0 });
    const toward = unit({
      x: out.x + front.x * HAND_FRONT,
      y: 0,
      z: out.z + front.z * HAND_FRONT,
    });
    return unit({ ...toward, y: HAND_LIFT });
  }
  return unit({ ...front, y: BOOTS_RISE });
}

export function focusView(part: Exclude<FocusPart, 'body'>, points: RiderPoints): View {
  const target = focusTarget(part, points);
  const direction = partDirection(part, points);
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

const yaw = (v: Point) => Math.atan2(v.x, v.z);

export function followTurn(offset: Point, from: Point, to: Point): Point {
  const angle = yaw(to) - yaw(from);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: offset.x * cos + offset.z * sin,
    y: offset.y,
    z: -offset.x * sin + offset.z * cos,
  };
}

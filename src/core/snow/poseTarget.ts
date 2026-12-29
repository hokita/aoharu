import { lerp, type Vec3 } from './vec';

export type JointName =
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'shoulderL'
  | 'elbowL'
  | 'shoulderR'
  | 'elbowR';

export const JOINT_NAMES: readonly JointName[] = [
  'spine',
  'chest',
  'neck',
  'head',
  'shoulderL',
  'elbowL',
  'shoulderR',
  'elbowR',
];

interface Hands {
  left: Vec3 | null;
  right: Vec3 | null;
}

export interface PoseTarget {
  roll: number;
  yaw: number;
  pitch: number;
  lift: number;
  pelvisY: number;
  pelvisX: number;
  stance: number;
  joints: Record<JointName, Vec3>;
  hands: Hands;
  wind: number;
  wave: number;
  boardPlanted: boolean;
  gogglesUp: boolean;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

function blendHand(a: Vec3 | null, b: Vec3 | null, k: number): Vec3 | null {
  if (a !== null && b !== null) return lerp(a, b, k);
  return k < 0.5 ? a : b;
}

function blendHands(a: Hands, b: Hands, k: number): Hands {
  return { left: blendHand(a.left, b.left, k), right: blendHand(a.right, b.right, k) };
}

function blendJoints(a: PoseTarget, b: PoseTarget, k: number): Record<JointName, Vec3> {
  const joints = { ...a.joints };
  for (const name of JOINT_NAMES) joints[name] = lerp(a.joints[name], b.joints[name], k);
  return joints;
}

export function blendPose(a: PoseTarget, b: PoseTarget, k: number): PoseTarget {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const snap = k < 0.5 ? a : b;
  return {
    roll: mix(a.roll, b.roll, k),
    yaw: mix(a.yaw, b.yaw, k),
    pitch: mix(a.pitch, b.pitch, k),
    lift: mix(a.lift, b.lift, k),
    pelvisY: mix(a.pelvisY, b.pelvisY, k),
    pelvisX: mix(a.pelvisX, b.pelvisX, k),
    stance: mix(a.stance, b.stance, k),
    joints: blendJoints(a, b, k),
    hands: blendHands(a.hands, b.hands, k),
    wind: mix(a.wind, b.wind, k),
    wave: mix(a.wave, b.wave, k),
    boardPlanted: snap.boardPlanted,
    gogglesUp: snap.gogglesUp,
  };
}

const ZERO: Vec3 = [0, 0, 0];
const REST_JOINTS: Record<JointName, Vec3> = {
  spine: ZERO,
  chest: ZERO,
  neck: ZERO,
  head: ZERO,
  shoulderL: ZERO,
  elbowL: ZERO,
  shoulderR: ZERO,
  elbowR: ZERO,
};

export function definePose(
  partial: Partial<Omit<PoseTarget, 'joints'>> & { joints: Partial<Record<JointName, Vec3>> },
): PoseTarget {
  const joints: Record<JointName, Vec3> = { ...REST_JOINTS, ...partial.joints };
  return {
    roll: 0,
    yaw: 0,
    pitch: 0,
    lift: 0,
    pelvisY: 0.8,
    pelvisX: 0,
    stance: 0.27,
    hands: { left: null, right: null },
    wind: 0.6,
    wave: 0,
    boardPlanted: false,
    gogglesUp: false,
    ...partial,
    joints,
  };
}

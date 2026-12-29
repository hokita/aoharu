import { add, scale, type Vec3 } from './vec';

export type Side = 'L' | 'R';

export type BoneName =
  | 'root'
  | 'pelvis'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'goggles'
  | `${'shoulder' | 'elbow' | 'hand' | 'hip' | 'knee' | 'ankle'}${Side}`
  | `pony${0 | 1 | 2 | 3}`
  | `scarf${0 | 1}`;

export interface BoneSpec {
  name: BoneName;
  parent: BoneName | null;
  offset: Vec3;
}

export const LEG_LENGTH = 0.43;
export const ARM_LENGTH = 0.25;
export const BOARD_LENGTH = 1.56;
const SHOULDER_RISE = 0.51;
const SHOULDER_SPAN = 0.17;
const HIP_SPAN = 0.095;
const PLANTED_TILT = 0.12;

const limbs = (side: Side, sign: number): BoneSpec[] => [
  { name: `shoulder${side}`, parent: 'chest', offset: [0, 0.19, sign * SHOULDER_SPAN] },
  { name: `elbow${side}`, parent: `shoulder${side}`, offset: [0, -ARM_LENGTH, 0] },
  { name: `hand${side}`, parent: `elbow${side}`, offset: [0, -ARM_LENGTH, 0] },
  { name: `hip${side}`, parent: 'pelvis', offset: [0, -0.04, sign * HIP_SPAN] },
  { name: `knee${side}`, parent: `hip${side}`, offset: [0, -LEG_LENGTH, 0] },
  { name: `ankle${side}`, parent: `knee${side}`, offset: [0, -LEG_LENGTH, 0] },
];

export const RIDER_BONES: readonly BoneSpec[] = [
  { name: 'root', parent: null, offset: [0, 0, 0] },
  { name: 'pelvis', parent: 'root', offset: [0, 0.92, 0] },
  { name: 'spine', parent: 'pelvis', offset: [0, 0.1, 0] },
  { name: 'chest', parent: 'spine', offset: [0, 0.22, 0] },
  { name: 'neck', parent: 'chest', offset: [0, 0.25, 0] },
  { name: 'head', parent: 'neck', offset: [0, 0.07, 0] },
  { name: 'goggles', parent: 'head', offset: [0, 0.13, 0] },
  ...limbs('L', -1),
  ...limbs('R', 1),
  { name: 'pony0', parent: 'head', offset: [-0.15, 0.13, 0] },
  { name: 'pony1', parent: 'pony0', offset: [0, -0.12, 0] },
  { name: 'pony2', parent: 'pony1', offset: [0, -0.12, 0] },
  { name: 'pony3', parent: 'pony2', offset: [0, -0.11, 0] },
  { name: 'scarf0', parent: 'neck', offset: [-0.08, 0.02, 0.05] },
  { name: 'scarf1', parent: 'scarf0', offset: [0, -0.13, 0] },
];

const sign = (side: Side) => (side === 'L' ? -1 : 1);

interface PelvisPlacement {
  pelvisX: number;
  pelvisY: number;
}

export function shoulderOf(pose: PelvisPlacement, side: Side): Vec3 {
  return [pose.pelvisX, pose.pelvisY + SHOULDER_RISE, sign(side) * SHOULDER_SPAN];
}

export function waistSideOf(pose: PelvisPlacement, side: Side): Vec3 {
  return [pose.pelvisX - 0.03, pose.pelvisY + 0.05, sign(side) * 0.19];
}

export const PLANTED_BOARD: { centre: Vec3; axis: Vec3 } = {
  centre: [-0.04, 0.7, -0.5],
  axis: [0, Math.cos(PLANTED_TILT), -Math.sin(PLANTED_TILT)],
};

export const plantedBoardTop = (): Vec3 =>
  add(PLANTED_BOARD.centre, scale(PLANTED_BOARD.axis, BOARD_LENGTH / 2));

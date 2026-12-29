import { type Bone, type Mesh, type Object3D, Quaternion, Vector3 } from 'three';
import { solveLeg } from '../../core/snow/legIk';
import { JOINT_NAMES, type PoseTarget } from '../../core/snow/poseTarget';
import {
  ARM_LENGTH,
  type BoneName,
  LEG_LENGTH,
  PLANTED_BOARD,
  RIDER_BONES,
  type Side,
} from '../../core/snow/riderBones';
import { settledTrail, stepTrail, type TrailState, trailAngles } from '../../core/snow/trail';
import { add, type Vec3 } from '../../core/snow/vec';

export interface RiderRig {
  bone(name: BoneName): Bone;
  board: Mesh;
}

export interface PoseClock {
  tMs: number;
  dtMs: number;
  still: boolean;
  steer: number;
}

const GOGGLES_UP = 0.7;
const FOOT_HEIGHT = 0.09;
const BOARD_RIDE_HEIGHT = 0.02;
const KNEE_BEND: Vec3 = [1, 0, 0];
const ELBOW_BEND: Record<Side, Vec3> = { L: [-0.3, -0.6, -0.8], R: [-0.3, -0.6, 0.8] };
const DOWN = new Vector3(0, -1, 0);
const SIDES: readonly Side[] = ['L', 'R'];

function rootRelative(rig: RiderRig, bone: Object3D): { position: Vec3; rotation: Quaternion } {
  const root = rig.bone('root');
  const inverse = root.getWorldQuaternion(new Quaternion()).invert();
  const local = root.worldToLocal(bone.getWorldPosition(new Vector3()));
  return {
    position: [local.x, local.y, local.z],
    rotation: inverse.multiply(bone.getWorldQuaternion(new Quaternion())),
  };
}

function aimChain(
  rig: RiderRig,
  names: [BoneName, BoneName, BoneName],
  target: Vec3,
  length: number,
  bend: Vec3,
) {
  const [upper, lower, end] = names.map((name) => rig.bone(name));
  const parent = upper.parent;
  if (parent === null) return;
  const parentRotation = rootRelative(rig, parent).rotation;
  const { thighDir, shinDir } = solveLeg(rootRelative(rig, upper).position, target, length, bend);
  const upperRotation = new Quaternion().setFromUnitVectors(DOWN, new Vector3(...thighDir));
  upper.quaternion.copy(parentRotation.clone().invert().multiply(upperRotation));
  const lowerRotation = new Quaternion().setFromUnitVectors(DOWN, new Vector3(...shinDir));
  lower.quaternion.copy(upperRotation.clone().invert().multiply(lowerRotation));
  end.quaternion.copy(lowerRotation.invert());
  upper.updateMatrixWorld(true);
}

function poseSpine(rig: RiderRig, pose: PoseTarget, clock: PoseClock) {
  for (const spec of RIDER_BONES) rig.bone(spec.name).rotation.set(0, 0, 0);
  const root = rig.bone('root');
  root.rotation.set(pose.pitch, pose.yaw, pose.roll);
  root.position.set(0, pose.lift, 0);
  rig.bone('pelvis').position.set(pose.pelvisX, pose.pelvisY, 0);
  for (const name of JOINT_NAMES) rig.bone(name).rotation.set(...pose.joints[name]);
  if (!clock.still) rig.bone('chest').rotation.z += Math.sin(clock.tMs * 0.0022) * 0.02;
  rig.bone('goggles').rotation.z = pose.gogglesUp ? GOGGLES_UP : 0;
}

function poseHair(rig: RiderRig, trail: TrailState) {
  const { pony, scarf } = trailAngles(trail);
  for (const i of [0, 1] as const) {
    rig.bone(`scarf${i}`).rotation.set(scarf[i][0], 0, scarf[i][1]);
  }
  for (const i of [0, 1, 2, 3] as const) {
    rig.bone(`pony${i}`).rotation.set(pony[i][0], 0, pony[i][1]);
  }
}

function poseBoard(rig: RiderRig, planted: boolean) {
  if (planted) {
    rig.board.position.set(...PLANTED_BOARD.centre);
    rig.board.rotation.set(Math.atan2(PLANTED_BOARD.axis[1], -PLANTED_BOARD.axis[2]), 0, 0);
  } else {
    rig.board.position.set(0, BOARD_RIDE_HEIGHT, 0);
    rig.board.rotation.set(0, 0, 0);
  }
}

function waveOffset(pose: PoseTarget, clock: PoseClock): Vec3 {
  if (clock.still || pose.wave === 0) return [0, 0, 0];
  return [0, 0, Math.sin(clock.tMs * 0.007) * 0.06 * pose.wave];
}

export function applyPose(
  rig: RiderRig,
  pose: PoseTarget,
  clock: PoseClock,
  trail: TrailState,
): TrailState {
  poseSpine(rig, pose, clock);
  const tilt = rig.bone('head').rotation.z;
  const nextTrail = clock.still
    ? settledTrail(pose.wind, clock.steer, tilt)
    : stepTrail(trail, pose.wind, clock.steer, tilt, clock.dtMs);
  poseHair(rig, nextTrail);
  poseBoard(rig, pose.boardPlanted);
  const root = rig.bone('root');
  root.updateMatrixWorld(true);
  for (const side of SIDES) {
    const foot: Vec3 = [0, FOOT_HEIGHT, (side === 'L' ? -1 : 1) * pose.stance];
    aimChain(rig, [`hip${side}`, `knee${side}`, `ankle${side}`], foot, LEG_LENGTH, KNEE_BEND);
  }
  const hands = {
    L: pose.hands.left,
    R: pose.hands.right === null ? null : add(pose.hands.right, waveOffset(pose, clock)),
  };
  for (const side of SIDES) {
    const hand = hands[side];
    if (hand !== null)
      aimChain(
        rig,
        [`shoulder${side}`, `elbow${side}`, `hand${side}`],
        hand,
        ARM_LENGTH,
        ELBOW_BEND[side],
      );
  }
  root.updateMatrixWorld(true);
  return nextTrail;
}

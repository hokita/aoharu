import type { SnowPhase } from './flow';
import { blendPose, definePose, type PoseTarget } from './poseTarget';
import type { Ride } from './ride';
import { plantedBoardTop, shoulderOf, waistSideOf } from './riderBones';
import { CARVE_SPEED } from './tuning';
import { add } from './vec';

export { blendPose, type PoseTarget } from './poseTarget';

export const CRASH_TUMBLE_MS = 600;
export const RESULT_AFTER_CRASH_MS = 1400;
export const BLEND_MS = 120;
const TUCK_IDLE_MS = 600;
const TUCK_SPEED = 18;

const TITLE_BASE = { pelvisY: 0.88, pelvisX: -0.01 };
const RESULT_BASE = { pelvisY: 0.9, pelvisX: 0 };

export const POSES = {
  title: definePose({
    ...TITLE_BASE,
    yaw: -0.35,
    wind: 0.1,
    wave: 1,
    gogglesUp: true,
    joints: {
      spine: [0.04, 0, -0.03],
      chest: [-0.03, -0.2, 0.02],
      head: [0.08, -0.3, 0.1],
      shoulderL: [0.18, 0, 0.1],
      elbowL: [0, 0, 0.3],
    },
    hands: { left: null, right: add(shoulderOf(TITLE_BASE, 'R'), [0.16, 0.23, 0.15]) },
  }),
  ride: definePose({
    pelvisY: 0.86,
    wind: 0.6,
    joints: {
      chest: [0, 0.48, 0],
      head: [0, 0.92, 0.05],
      shoulderL: [1.0, 0, 0.6],
      elbowL: [0, 0, 0.35],
      shoulderR: [-0.75, 0, 0.3],
      elbowR: [0, 0, 0.55],
    },
  }),
  carveRight: definePose({
    roll: -0.38,
    yaw: -0.32,
    pelvisY: 0.76,
    pelvisX: 0.06,
    wind: 0.75,
    joints: {
      spine: [0, 0, -0.28],
      chest: [0, 0.45, 0],
      head: [0, 0.95, 0.15],
      shoulderL: [1.15, 0, 0.35],
      elbowL: [0, 0, 0.3],
      shoulderR: [-0.9, 0, -0.35],
      elbowR: [0, 0, 0.5],
    },
  }),
  carveLeft: definePose({
    roll: 0.36,
    yaw: 0.3,
    pelvisY: 0.72,
    pelvisX: -0.08,
    wind: 0.75,
    joints: {
      spine: [0, 0, 0.12],
      chest: [0, 0.5, 0],
      head: [0, 0.9, -0.05],
      shoulderL: [0.9, 0, 0.85],
      elbowL: [0, 0, 0.4],
      shoulderR: [-0.6, 0, 0.9],
      elbowR: [0, 0, 0.6],
    },
  }),
  tuck: definePose({
    pelvisY: 0.58,
    pelvisX: 0.02,
    wind: 0.95,
    joints: {
      spine: [0, 0, -0.55],
      chest: [0, 0.35, -0.25],
      head: [0, 0.9, 0.55],
      shoulderL: [0.25, 0, 1.25],
      elbowL: [0, 0, 1.6],
      shoulderR: [-0.25, 0, 1.15],
      elbowR: [0, 0, 1.7],
    },
  }),
  crashStart: definePose({
    roll: 0.2,
    yaw: 0.1,
    pelvisY: 0.78,
    wind: 0.6,
    joints: {
      spine: [0, 0, 0.1],
      chest: [0, 0.4, 0],
      head: [0, 0.7, 0.1],
      shoulderL: [1.8, 0, 0.6],
      elbowL: [0, 0, 0.3],
      shoulderR: [-1.8, 0, 0.6],
      elbowR: [0, 0, 0.3],
    },
  }),
  crash: definePose({
    roll: 0.95,
    yaw: 0.55,
    pitch: 0.15,
    lift: 0.22,
    pelvisY: 0.5,
    pelvisX: -0.1,
    wind: 0.3,
    joints: {
      spine: [0, 0, 0.35],
      chest: [0, 0.3, 0.15],
      head: [0, 0.4, 0.35],
      shoulderL: [2.5, 0, 1.0],
      elbowL: [0, 0, 0.5],
      shoulderR: [-2.4, 0, 0.9],
      elbowR: [0, 0, 0.6],
    },
  }),
  result: definePose({
    ...RESULT_BASE,
    yaw: -0.4,
    stance: 0.16,
    wind: 0.12,
    gogglesUp: true,
    boardPlanted: true,
    joints: {
      spine: [-0.06, 0, 0],
      chest: [0.05, -0.15, 0.02],
      head: [-0.1, -0.35, 0.1],
    },
    hands: { left: plantedBoardTop(), right: waistSideOf(RESULT_BASE, 'R') },
  }),
} as const;

export interface RiderPoseInput {
  phase: SnowPhase;
  ride: Ride;
  steerIdleMs: number;
  crashMs: number;
}

function ridingPose(ride: Ride, steerIdleMs: number): PoseTarget {
  if (ride.v >= TUCK_SPEED && steerIdleMs >= TUCK_IDLE_MS) return POSES.tuck;
  const carve = Math.max(-1, Math.min(1, ride.vx / CARVE_SPEED));
  return blendPose(POSES.ride, carve >= 0 ? POSES.carveRight : POSES.carveLeft, Math.abs(carve));
}

function crashPose(crashMs: number): PoseTarget {
  return blendPose(POSES.crashStart, POSES.crash, crashMs / CRASH_TUMBLE_MS);
}

export function riderPose({ phase, ride, steerIdleMs, crashMs }: RiderPoseInput): PoseTarget {
  if (ride.crashed) {
    if (phase === 'result' && crashMs >= RESULT_AFTER_CRASH_MS) return POSES.result;
    return crashPose(crashMs);
  }
  if (phase === 'riding' || phase === 'paused') return ridingPose(ride, steerIdleMs);
  return POSES.title;
}

export function approachPose(current: PoseTarget, target: PoseTarget, dtMs: number): PoseTarget {
  return {
    ...blendPose(current, target, 1 - Math.exp(-Math.max(dtMs, 0) / BLEND_MS)),
    hands: target.hands,
    boardPlanted: target.boardPlanted,
    gogglesUp: target.gogglesUp,
  };
}

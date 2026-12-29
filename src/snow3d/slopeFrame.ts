import type { PoseTarget } from '../core/snow/poseTarget';
import { seeded } from '../core/snow/random';
import {
  type MotionFrame,
  RIDER_MOTION_START,
  type RiderMotion,
  stepRiderMotion,
} from '../core/snow/riderMotion';
import { type Chip, SPRAY_START, type SprayState, stepSpray } from '../core/snow/spray';
import { type Quality, qualityStart, stepQuality } from './quality';
import type { PoseClock } from './rider/applyPose';
import { type CameraView, shakeView, stepCamera, type ViewInput } from './slopeLayout';

export const SPRAY_SEED = 11;

export interface SlopeFrameInput extends MotionFrame {
  frameMs: number;
}

export interface SlopeFrameState {
  motion: RiderMotion;
  chase: number | null;
  tMs: number;
  spray: SprayState;
  rand: () => number;
  quality: Quality;
}

export interface SlopeFrame {
  state: SlopeFrameState;
  pose: PoseTarget;
  clock: PoseClock;
  viewInput: ViewInput;
  chips: readonly Chip[];
  view: CameraView;
  pixelRatio: number;
  shadowsOff: boolean;
}

export function slopeFrameStart(pixelRatio: number, { shadows = false } = {}): SlopeFrameState {
  return {
    motion: RIDER_MOTION_START,
    chase: null,
    tMs: 0,
    spray: SPRAY_START,
    rand: seeded(SPRAY_SEED),
    quality: qualityStart(pixelRatio, { shadows }),
  };
}

export function stepSlopeFrame(state: SlopeFrameState, frame: SlopeFrameInput): SlopeFrame {
  const { phase, ride, dtMs, still, steer } = frame;
  const tMs = state.tMs + dtMs;
  const motion = stepRiderMotion(state.motion, frame);
  const viewInput = { phase, ride, crashMs: motion.clock.crashMs };
  const spray = stepSpray(state.spray, frame, dtMs, state.rand);
  const shot = stepCamera(state.chase, viewInput, dtMs, still);
  const quality = stepQuality(state.quality, frame.frameMs);
  return {
    state: { motion, chase: shot.chase, tMs, spray, rand: state.rand, quality },
    pose: motion.pose,
    clock: { tMs, dtMs, still, steer },
    viewInput,
    chips: spray.chips,
    view: shakeView(shot.view, motion.clock.crashMs, still),
    pixelRatio: quality.ratio,
    shadowsOff: quality.shadowsOff,
  };
}

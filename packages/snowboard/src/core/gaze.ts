import { headTurn, type Riding } from './riderPose.ts';
import { ridingOf } from './view.ts';

const DEGREES = Math.PI / 180;

export const SPIN_LEAD_SECONDS = 0.25;
export const MAX_SPIN_LEAD = 60 * DEGREES;
export const GAZE_EASE_SECONDS = 0.12;
export const HEAD_TURN_LIMIT = 50 * DEGREES;
export const SPINE_TWIST_LIMIT = 45 * DEGREES;
export const NECK_SHARE = 0.4;
const SETTLED_GAZE = 1 * DEGREES;

export type UpperBodyTurn = { spine: number; neck: number; head: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function spinLead(rate: number): number {
  return clamp(rate * SPIN_LEAD_SECONDS, -MAX_SPIN_LEAD, MAX_SPIN_LEAD);
}

export function spottedRiding(angle: number, rate: number): Riding {
  return ridingOf(angle + spinLead(rate));
}

export function gazeTarget(
  edge: number,
  riding: Riding,
  spinRate: number,
  grabbing = false,
): number {
  return grabbing ? 0 : headTurn(edge, riding) + spinLead(spinRate);
}

export function turnsUpperBody(gaze: number, grabbing: boolean): boolean {
  return !grabbing || Math.abs(gaze) > SETTLED_GAZE;
}

export function easeGaze(current: number, target: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-dt / GAZE_EASE_SECONDS));
}

export function splitTurn(turn: number, bakedFace: number): UpperBodyTurn {
  const headAndNeck = clamp(turn, -HEAD_TURN_LIMIT - bakedFace, HEAD_TURN_LIMIT - bakedFace);
  return {
    spine: clamp(turn - headAndNeck, -SPINE_TWIST_LIMIT, SPINE_TWIST_LIMIT),
    neck: headAndNeck * NECK_SHARE,
    head: headAndNeck * (1 - NECK_SHARE),
  };
}

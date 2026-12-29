import { MAX_WIND, type Spring, settleWind, stepSpring } from './spring';

type Angle = [number, number];

export interface TrailState {
  back: Spring;
  side: Spring;
  tMs: number;
  still: boolean;
}

export const TRAIL_CAP = 1.45;
const SIDE_CAP = 0.5;
const STEER_SWING = 0.3;
const TILT_SWING = 0.8;
const SWAY = 0.08;

export const TRAIL_START: TrailState = {
  back: { value: 0, velocity: 0 },
  side: { value: 0, velocity: 0 },
  tMs: 0,
  still: false,
};

const sideTarget = (steer: number, headTilt: number) =>
  -steer * STEER_SWING - headTilt * TILT_SWING;

export function stepTrail(
  state: TrailState,
  wind: number,
  steer: number,
  headTilt: number,
  dtMs: number,
): TrailState {
  return {
    back: stepSpring(state.back, wind, dtMs),
    side: stepSpring(state.side, sideTarget(steer, headTilt), dtMs, SIDE_CAP),
    tMs: state.tMs + Math.max(dtMs, 0),
    still: false,
  };
}

export function settledTrail(wind: number, steer: number, headTilt: number): TrailState {
  return {
    back: settleWind(wind),
    side: settleWind(sideTarget(steer, headTilt), SIDE_CAP),
    tMs: 0,
    still: true,
  };
}

export function trailAngles(state: TrailState): { pony: Angle[]; scarf: Angle[] } {
  const back = Math.max(0, state.back.value);
  const side = state.side.value;
  const sway = (rate: number, phase: number) =>
    state.still ? 0 : Math.sin(state.tMs * rate + phase) * SWAY * (back / MAX_WIND);
  const pony: Angle[] = [0, 1, 2, 3].map((i) => [
    -back * (i === 0 ? 0.9 : 0.12) + sway(0.006, i * 0.9),
    i === 0 ? -0.25 - back * 0.3 + side * 0.8 : -0.04 - back * 0.05 + side * 0.1,
  ]);
  const scarf: Angle[] = [0, 1].map((i) => [
    -back * (i === 0 ? 1.4 : 0.15) + sway(0.009, i * 1.3),
    i === 0 ? -0.2 - back * 0.3 + side * 0.5 : -back * 0.1,
  ]);
  return { pony, scarf };
}

import { describe, expect, it } from 'vitest';

import { initialRide } from '../core/snow/ride';
import { RIDER_MOTION_START, stepRiderMotion } from '../core/snow/riderMotion';
import { POSES } from '../core/snow/riderPose';

const crashed = { ...initialRide(1), crashed: true };
const frame = (still: boolean) => ({
  phase: 'result' as const,
  ride: crashed,
  steer: 0 as const,
  dtMs: 16,
  still,
});

describe('stepRiderMotion', () => {
  it('starts a crash with the tumble', () => {
    expect(stepRiderMotion(RIDER_MOTION_START, frame(false)).pose).toEqual(POSES.crashStart);
  });

  it('cuts a crash straight to the settled pose with reduced motion', () => {
    expect(stepRiderMotion(RIDER_MOTION_START, frame(true)).pose).toEqual(POSES.crash);
  });

  it('jumps to each new pose with reduced motion instead of blending', () => {
    const riding = stepRiderMotion(RIDER_MOTION_START, {
      phase: 'riding',
      ride: initialRide(1),
      steer: 0,
      dtMs: 16,
      still: true,
    });
    expect(
      stepRiderMotion(riding, { ...frame(true), phase: 'title', ride: initialRide(1) }).pose,
    ).toEqual(POSES.title);
  });

  it('blends toward a new pose with motion on', () => {
    const riding = stepRiderMotion(RIDER_MOTION_START, {
      phase: 'riding',
      ride: initialRide(1),
      steer: 0,
      dtMs: 16,
      still: false,
    });
    const next = stepRiderMotion(riding, { ...frame(false), phase: 'title', ride: initialRide(1) });
    expect(next.pose).not.toEqual(POSES.title);
  });
});

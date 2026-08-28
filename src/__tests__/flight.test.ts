import { describe, expect, it } from 'vitest';

import { createFlight, flap, step, tiltOf } from '../core/flight';
import { FLAP_VY, GRAVITY, MAX_FALL_VY, TILT_DOWN, TILT_UP } from '../core/tuning';

describe('flight', () => {
  it('starts at the given y with no velocity', () => {
    expect(createFlight(360)).toEqual({ y: 360, vy: 0 });
  });

  it('accelerates downward under gravity', () => {
    const s = step(createFlight(360), 100); // 0.1s
    expect(s.vy).toBeCloseTo(GRAVITY * 0.1);
    expect(s.y).toBeGreaterThan(360);
  });

  it('does not mutate the input state', () => {
    const before = createFlight(360);
    step(before, 100);
    expect(before).toEqual({ y: 360, vy: 0 });
  });

  it('clamps fall speed to terminal velocity', () => {
    let s = createFlight(360);
    for (let i = 0; i < 50; i++) s = step(s, 100);
    expect(s.vy).toBe(MAX_FALL_VY);
  });

  it('flap sets velocity rather than adding to it', () => {
    const once = flap(createFlight(360));
    const twice = flap(once);
    expect(once.vy).toBe(FLAP_VY);
    expect(twice.vy).toBe(FLAP_VY); // repeated taps must not stack into a launch
  });

  it('tilts nose-up right after a flap and nose-down at terminal fall', () => {
    expect(tiltOf({ y: 0, vy: FLAP_VY })).toBeCloseTo(TILT_UP);
    expect(tiltOf({ y: 0, vy: MAX_FALL_VY })).toBeCloseTo(TILT_DOWN);
  });

  it('clamps tilt for velocities outside the flap→terminal range', () => {
    expect(tiltOf({ y: 0, vy: FLAP_VY * 2 })).toBeCloseTo(TILT_UP);
    expect(tiltOf({ y: 0, vy: MAX_FALL_VY * 2 })).toBeCloseTo(TILT_DOWN);
  });
});

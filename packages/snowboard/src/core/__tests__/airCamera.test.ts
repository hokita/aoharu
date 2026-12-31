import { describe, expect, it } from 'vitest';
import { AIR_CAMERA, airPull, isLongAir, pullShown } from '../airCamera.ts';

const FRAME = 1 / 60;

function hold(pull: number, wanted: boolean, seconds: number): number {
  let next = pull;
  for (let t = 0; t < seconds - 1e-9; t += FRAME) next = airPull(next, wanted, FRAME);
  return next;
}

describe('isLongAir', () => {
  it('counts a take-off that promised 0.8 s or more, while she is in the air', () => {
    expect(isLongAir('air', 1.3)).toBe(true);
    expect(isLongAir('air', AIR_CAMERA.minAirSeconds)).toBe(true);
  });

  it('leaves a full ollie on the flat and a roller hop alone', () => {
    expect(isLongAir('air', (2 * Math.sqrt(2 * 9.81 * 0.7)) / 9.81)).toBe(false);
    expect(isLongAir('air', 0.3)).toBe(false);
  });

  it('is off once she is down or on a rail', () => {
    expect(isLongAir('landed', 1.3)).toBe(false);
    expect(isLongAir('grind', 1.3)).toBe(false);
  });
});

describe('airPull', () => {
  it('pulls all the way out in a quarter second', () => {
    expect(hold(0, true, AIR_CAMERA.inSeconds / 2)).toBeCloseTo(0.5, 1);
    expect(hold(0, true, AIR_CAMERA.inSeconds)).toBeCloseTo(1, 9);
    expect(hold(0, true, 1)).toBe(1);
    expect(AIR_CAMERA.inSeconds).toBe(0.25);
  });

  it('eases back in 0.4 s once she is down', () => {
    expect(hold(1, false, AIR_CAMERA.outSeconds / 2)).toBeCloseTo(0.5, 1);
    expect(hold(1, false, AIR_CAMERA.outSeconds)).toBeCloseTo(0, 9);
    expect(hold(1, false, 1)).toBe(0);
    expect(AIR_CAMERA.outSeconds).toBe(0.4);
  });

  it('shows the pull eased at both ends', () => {
    expect(pullShown(0)).toBe(0);
    expect(pullShown(1)).toBe(1);
    expect(pullShown(0.5)).toBeCloseTo(0.5, 6);
    expect(pullShown(0.1)).toBeLessThan(0.1);
  });
});

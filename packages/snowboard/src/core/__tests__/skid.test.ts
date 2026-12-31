import { describe, expect, it } from 'vitest';

import { startRun } from '../run.ts';
import { easeSkid, SKID, skidding, skidTarget } from '../skid.ts';

const DEGREES = Math.PI / 180;
const riding = { ...startRun(), phase: 'riding' as const };

describe('skidTarget', () => {
  it('turns the board well across the fall line while braking', () => {
    expect(Math.abs(skidTarget(true, 'regular'))).toBeGreaterThanOrEqual(60 * DEGREES);
    expect(Math.abs(skidTarget(true, 'regular'))).toBeLessThanOrEqual(90 * DEGREES);
  });

  it('turns the other way riding switch, so she always stops on her heel edge', () => {
    expect(skidTarget(true, 'switch')).toBeCloseTo(-skidTarget(true, 'regular'));
  });

  it('points the board back down the hill when the brake is let go', () => {
    expect(skidTarget(false, 'regular')).toBe(0);
  });
});

describe('easeSkid', () => {
  it('swings most of the way round within a quarter second', () => {
    let angle = 0;
    for (let t = 0; t < 0.25; t += 1 / 60) angle = easeSkid(angle, SKID.angle, 1 / 60);
    expect(angle).toBeGreaterThan(SKID.angle * 0.8);
    expect(angle).toBeLessThanOrEqual(SKID.angle);
  });
});

describe('skidding', () => {
  it('skids while the brake is held on the snow', () => {
    expect(skidding(true, riding, false)).toBe(true);
  });

  it('skids while wobbling out of a sketchy landing', () => {
    expect(skidding(true, { ...riding, phase: 'wobble' }, false)).toBe(true);
  });

  it('does not skid in the air, before the start or after a fall', () => {
    expect(skidding(true, riding, true)).toBe(false);
    expect(skidding(true, startRun(), false)).toBe(false);
    expect(skidding(true, { ...riding, phase: 'fallen' }, false)).toBe(false);
  });

  it('does not skid without the brake', () => {
    expect(skidding(false, riding, false)).toBe(false);
  });
});

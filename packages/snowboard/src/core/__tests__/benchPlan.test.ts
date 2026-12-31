import { describe, expect, it } from 'vitest';

import { benchPlan, passSettings } from '../benchPlan.ts';
import { TIERS } from '../quality.ts';

describe('benchPlan', () => {
  it('is off without ?bench', () => {
    expect(benchPlan('')).toBeNull();
    expect(benchPlan('?debug=stats')).toBeNull();
  });

  it('rides one long baseline pass for ?bench=1', () => {
    expect(benchPlan('?bench=1')).toEqual([{ name: 'baseline', seconds: 60, off: null }]);
  });

  it('turns one feature off per pass for ?bench=ab, with the baseline first and last', () => {
    const plan = benchPlan('?bench=ab') ?? [];
    expect(plan.map((pass) => pass.name)).toEqual([
      'baseline',
      'no shadows',
      'no snow trail',
      'no spray',
      'no fog',
      'no sun flare',
      'pixel ratio ×⅔',
      'baseline again',
    ]);
    expect(new Set(plan.map((pass) => pass.seconds))).toEqual(new Set([30]));
  });
});

describe('passSettings', () => {
  const medium = TIERS.medium;

  it('keeps the tier as it is for a baseline pass', () => {
    expect(passSettings(medium, null, 3)).toEqual({ ...medium, fog: true });
  });

  it('switches off only the pass feature', () => {
    expect(passSettings(medium, 'shadows', 3)).toEqual({ ...medium, shadows: false, fog: true });
    expect(passSettings(medium, 'trail', 3)).toEqual({ ...medium, trackSeconds: 0, fog: true });
    expect(passSettings(medium, 'spray', 3)).toEqual({ ...medium, sprayPool: 0, fog: true });
    expect(passSettings(medium, 'fog', 3)).toEqual({ ...medium, fog: false });
    expect(passSettings(medium, 'flare', 3)).toEqual({ ...medium, flare: false, fog: true });
  });

  it('draws two thirds of the pixels per side for the pixel ratio pass', () => {
    expect(passSettings(medium, 'pixelRatio', 3).pixelRatio).toBeCloseTo(
      (medium.pixelRatio * 2) / 3,
    );
  });

  it('takes two thirds of the ratio the screen really renders at when it is under the tier cap', () => {
    expect(passSettings(medium, 'pixelRatio', 1).pixelRatio).toBeCloseTo(2 / 3);
  });
});

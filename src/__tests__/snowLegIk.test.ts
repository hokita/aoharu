import { describe, expect, it } from 'vitest';

import { solveLeg } from '../core/snow/legIk';
import { add, dot, length, scale, sub, type Vec3 } from '../core/snow/vec';

const HIP: Vec3 = [0, 0.86, 0.095];
const LEG = 0.43;
const FORWARD: Vec3 = [1, 0, 0];

function ankleOf(hip: Vec3, target: Vec3) {
  const { thighDir, shinDir } = solveLeg(hip, target, LEG, FORWARD);
  const knee = add(hip, scale(thighDir, LEG));
  return { knee, ankle: add(knee, scale(shinDir, LEG)), thighDir, shinDir };
}

function seededTargets(count: number): Vec3[] {
  let s = 7;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from(
    { length: count },
    (): Vec3 => [(next() - 0.5) * 0.6, 0.1 + next() * 0.5, (next() - 0.5) * 0.6],
  );
}

describe('solveLeg', () => {
  it('lands the ankle within 1 mm of any reachable target', () => {
    for (const target of seededTargets(200)) {
      if (length(sub(target, HIP)) >= 2 * LEG) continue;
      expect(length(sub(ankleOf(HIP, target).ankle, target))).toBeLessThan(0.001);
    }
  });

  it('returns unit directions', () => {
    const { thighDir, shinDir } = ankleOf(HIP, [0.1, 0.2, 0.27]);
    expect(length(thighDir)).toBeCloseTo(1, 6);
    expect(length(shinDir)).toBeCloseTo(1, 6);
  });

  it('straightens toward a target out of reach without NaN', () => {
    const target: Vec3 = [0, -2, 0.095];
    const { thighDir, shinDir, ankle } = ankleOf(HIP, target);
    for (const v of [...thighDir, ...shinDir, ...ankle]) expect(Number.isNaN(v)).toBe(false);
    expect(thighDir[1]).toBeCloseTo(-1, 6);
    expect(shinDir[1]).toBeCloseTo(-1, 6);
  });

  it('copes with a target on the hip itself', () => {
    const { thighDir, shinDir } = ankleOf(HIP, HIP);
    for (const v of [...thighDir, ...shinDir]) expect(Number.isNaN(v)).toBe(false);
  });

  it('always bends the knee toward forward', () => {
    for (const target of seededTargets(200)) {
      const { knee } = ankleOf(HIP, target);
      const line = sub(target, HIP);
      const along = dot(sub(knee, HIP), line) / Math.max(dot(line, line), 1e-9);
      const offset = sub(sub(knee, HIP), scale(line, along));
      expect(dot(offset, FORWARD)).toBeGreaterThanOrEqual(-1e-9);
    }
  });
});

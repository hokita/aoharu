import { describe, expect, it } from 'vitest';

import { flipQuality, impactQuality, LANDING, spinQuality, worstOf } from '../landing.ts';

const DEG = Math.PI / 180;

describe('landing quality', () => {
  it('lands a spin clean up to 50° off, sketchy up to 90°, and falls past it', () => {
    expect(spinQuality(49 * DEG, 5)).toBe('clean');
    expect(spinQuality(51 * DEG, 5)).toBe('sketchy');
    expect(spinQuality(89 * DEG, 5)).toBe('sketchy');
    expect(spinQuality(91 * DEG, 5)).toBe('fall');
  });

  it('falls from 80° off when landing fast', () => {
    expect(spinQuality(85 * DEG, LANDING.fastSpeed - 0.1)).toBe('sketchy');
    expect(spinQuality(85 * DEG, LANDING.fastSpeed)).toBe('fall');
    expect(spinQuality(79 * DEG, LANDING.fastSpeed + 5)).toBe('sketchy');
  });

  it('lands a flip clean up to 50° off, sketchy up to 100°, and falls past it', () => {
    expect(flipQuality(49 * DEG)).toBe('clean');
    expect(flipQuality(60 * DEG)).toBe('sketchy');
    expect(flipQuality(99 * DEG)).toBe('sketchy');
    expect(flipQuality(101 * DEG)).toBe('fall');
  });

  it('takes hard touchdowns up to 11 m/s clean, up to 15 sketchy, and falls past it', () => {
    expect(impactQuality(10.9)).toBe('clean');
    expect(impactQuality(12)).toBe('sketchy');
    expect(impactQuality(14.9)).toBe('sketchy');
    expect(impactQuality(15.1)).toBe('fall');
  });

  it('judges a landing by its worst part', () => {
    expect(worstOf(['clean', 'clean'])).toBe('clean');
    expect(worstOf(['clean', 'sketchy', 'clean'])).toBe('sketchy');
    expect(worstOf(['sketchy', 'fall'])).toBe('fall');
  });
});

import { describe, expect, it } from 'vitest';
import { WIDTH } from '../gameConfig';
import { TYPE } from '../ui/typeScale';

const NARROW_PHONE = 390;
const MIN_CSS_PX = 12;

describe('the type scale', () => {
  it('keeps its smallest step at 12 CSS px or more on a 390px phone', () => {
    const smallest = Math.min(...Object.values(TYPE));
    expect(smallest * (NARROW_PHONE / WIDTH)).toBeGreaterThanOrEqual(MIN_CSS_PX);
  });

  it('climbs in steps of at least a fifth', () => {
    const steps = Object.values(TYPE).sort((a, b) => a - b);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i] / steps[i - 1]).toBeGreaterThanOrEqual(1.2);
    }
  });
});

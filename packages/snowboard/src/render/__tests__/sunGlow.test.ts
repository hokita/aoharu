import { describe, expect, it } from 'vitest';

import shared from '../../../blender/props/scripts/sky.json' with { type: 'json' };
import { SUN_GLOW_GLSL } from '../sunGlow.ts';

describe('SUN_GLOW_GLSL', () => {
  it('sums the glow terms the Blender mountain ranges are baked with', () => {
    for (const { weight, power } of shared.glowTerms) {
      expect(SUN_GLOW_GLSL).toContain(`${weight.toFixed(4)} * pow(toSun, ${power.toFixed(1)})`);
    }
  });
});

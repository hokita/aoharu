import { describe, expect, it } from 'vitest';

import { hudText } from '../hud.ts';

describe('hudText', () => {
  it('shows minutes, seconds and tenths, then speed in km/h', () => {
    expect(hudText(41.34, 13.4)).toBe('0:41.3 · 48 km/h');
    expect(hudText(75.06, 0)).toBe('1:15.0 · 0 km/h');
  });
});

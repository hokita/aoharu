import { describe, expect, it } from 'vitest';

import { scoreText, speedText } from '../hud.ts';

describe('speedText', () => {
  it('shows the speed in whole km/h', () => {
    expect(speedText(13.4)).toBe('48');
    expect(speedText(0)).toBe('0');
  });
});

describe('scoreText', () => {
  it('groups thousands with commas', () => {
    expect(scoreText(1250)).toBe('1,250');
    expect(scoreText(0)).toBe('0');
    expect(scoreText(1234567)).toBe('1,234,567');
  });
});

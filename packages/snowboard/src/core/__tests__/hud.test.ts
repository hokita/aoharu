import { describe, expect, it } from 'vitest';

import { scoreText, speedText, trickText } from '../hud.ts';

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

describe('trickText', () => {
  it('names the rotation and the points, and says when she lands switch', () => {
    expect(trickText({ halfTurns: 2, points: 800, switchStance: false, seconds: 1 })).toBe(
      '360 +800',
    );
    expect(trickText({ halfTurns: 1, points: 300, switchStance: true, seconds: 1 })).toBe(
      'スイッチ 180 +300',
    );
  });

  it('shows nothing without a trick', () => {
    expect(trickText(null)).toBe('');
  });
});

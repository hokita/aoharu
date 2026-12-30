import { describe, expect, it } from 'vitest';

import { restingGrab } from '../grab.ts';
import { scoreText, speedText, trickLine, trickText } from '../hud.ts';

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
    expect(
      trickText({ halfTurns: 2, points: 800, switchStance: false, grab: null, seconds: 1 }),
    ).toBe('360 +800');
    expect(
      trickText({ halfTurns: 1, points: 300, switchStance: true, grab: null, seconds: 1 }),
    ).toBe('スイッチ 180 +300');
  });

  it('shows nothing without a trick', () => {
    expect(trickText(null)).toBe('');
  });

  it('names the grab before the rotation', () => {
    const trick = { halfTurns: 2, points: 1050, switchStance: false, seconds: 1 };
    expect(trickText({ ...trick, grab: 'indy' })).toBe('インディ 360 +1,050');
    expect(trickText({ ...trick, switchStance: true, grab: 'melon' })).toBe(
      'スイッチ メロン 360 +1,050',
    );
  });

  it('shows a grab without a spin as the grab and its points', () => {
    expect(
      trickText({ halfTurns: 0, points: 350, switchStance: false, grab: 'tail', seconds: 1 }),
    ).toBe('テール +350');
  });
});

describe('trickLine', () => {
  const grab = { kind: 'nose' as const, seconds: 0.3, holding: true, blocked: false };

  it('names the grab while she holds it', () => {
    expect(trickLine(null, grab)).toBe('ノーズ');
  });

  it('shows nothing once the grab is let go before the landing pays it', () => {
    expect(trickLine(null, { ...grab, holding: false })).toBe('');
  });

  it('shows the landed trick over the grab', () => {
    const trick = {
      halfTurns: 0,
      points: 320,
      switchStance: false,
      grab: 'nose' as const,
      seconds: 1,
    };
    expect(trickLine(trick, restingGrab())).toBe('ノーズ +320');
  });
});

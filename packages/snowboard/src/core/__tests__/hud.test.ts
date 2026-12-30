import { describe, expect, it } from 'vitest';

import { restingFlip } from '../flip.ts';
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
      trickText({
        halfTurns: 2,
        points: 800,
        switchStance: false,
        grab: null,
        flip: null,
        flips: 0,
        grind: null,
        seconds: 1,
      }),
    ).toBe('360 +800');
    expect(
      trickText({
        halfTurns: 1,
        points: 300,
        switchStance: true,
        grab: null,
        flip: null,
        flips: 0,
        grind: null,
        seconds: 1,
      }),
    ).toBe('スイッチ 180 +300');
  });

  it('shows nothing without a trick', () => {
    expect(trickText(null)).toBe('');
  });

  it('names the grab before the rotation', () => {
    const trick = {
      halfTurns: 2,
      points: 1050,
      switchStance: false,
      flip: null,
      flips: 0,
      grind: null,
      seconds: 1,
    };
    expect(trickText({ ...trick, grab: 'indy' })).toBe('インディ 360 +1,050');
    expect(trickText({ ...trick, switchStance: true, grab: 'melon' })).toBe(
      'スイッチ メロン 360 +1,050',
    );
  });

  it('names the flip first, then the grab and the rotation', () => {
    expect(
      trickText({
        halfTurns: 0,
        points: 1350,
        switchStance: false,
        grab: 'indy',
        flip: 'back',
        flips: 1,
        grind: null,
        seconds: 1,
      }),
    ).toBe('バックフリップ インディ +1,350');
    expect(
      trickText({
        halfTurns: 2,
        points: 1800,
        switchStance: false,
        grab: null,
        flip: 'front',
        flips: 1,
        grind: null,
        seconds: 1,
      }),
    ).toBe('フロントフリップ 360 +1,800');
  });

  it('names the grind first, as the feature and how the board sat on it', () => {
    const trick = {
      halfTurns: 2,
      points: 900,
      switchStance: false,
      grab: null,
      flip: null,
      flips: 0,
      seconds: 1,
    };
    expect(trickText({ ...trick, grind: { kind: 'box', slide: false } })).toBe(
      'ボックス 50-50 360 +900',
    );
    expect(trickText({ ...trick, halfTurns: 0, grind: { kind: 'rail', slide: true } })).toBe(
      'レール ボードスライド +900',
    );
  });

  it('shows a grab without a spin as the grab and its points', () => {
    expect(
      trickText({
        halfTurns: 0,
        points: 350,
        switchStance: false,
        grab: 'tail',
        flip: null,
        flips: 0,
        grind: null,
        seconds: 1,
      }),
    ).toBe('テール +350');
  });
});

describe('trickLine', () => {
  const grab = { kind: 'nose' as const, seconds: 0.3, holding: true, blocked: false };

  it('names the grab while she holds it', () => {
    expect(trickLine(null, grab, restingFlip(), null)).toBe('ノーズ');
  });

  it('names the flip while she turns it, with the grab she holds', () => {
    const flipping = { ...restingFlip(), direction: 'front' as const, angle: 1 };
    expect(trickLine(null, restingGrab(), flipping, null)).toBe('フロントフリップ');
    expect(trickLine(null, grab, flipping, null)).toBe('フロントフリップ ノーズ');
  });

  it('names the grind while she is on it', () => {
    const grinding = { kind: 'rail' as const, slide: false };
    expect(trickLine(null, restingGrab(), restingFlip(), grinding)).toBe('レール 50-50');
  });

  it('shows nothing once the grab is let go before the landing pays it', () => {
    expect(trickLine(null, { ...grab, holding: false }, restingFlip(), null)).toBe('');
  });

  it('shows the landed trick over the grab', () => {
    const trick = {
      halfTurns: 0,
      points: 320,
      switchStance: false,
      grab: 'nose' as const,
      flip: null,
      flips: 0,
      grind: null,
      seconds: 1,
    };
    expect(trickLine(trick, restingGrab(), restingFlip(), null)).toBe('ノーズ +320');
  });
});

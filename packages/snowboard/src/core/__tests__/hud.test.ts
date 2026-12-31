import { describe, expect, it } from 'vitest';

import { restingFlip } from '../flip.ts';
import { restingGrab } from '../grab.ts';
import {
  brakeLabel,
  scoreLine,
  scoreText,
  speedText,
  trickLine,
  trickName,
  trickText,
} from '../hud.ts';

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
  it('marks a sketchy landing before the trick name', () => {
    expect(
      trickText({
        halfTurns: 2,
        points: 400,
        switchStance: false,
        grab: null,
        flip: null,
        flips: 0,
        grind: null,
        press: null,
        seconds: 1,
        sketchy: true,
      }),
    ).toBe('ギリギリ 360 +400');
  });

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
        press: null,
        seconds: 1,
        sketchy: false,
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
        press: null,
        seconds: 1,
        sketchy: false,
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
      press: null,
      seconds: 1,
      sketchy: false,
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
        press: null,
        seconds: 1,
        sketchy: false,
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
        press: null,
        seconds: 1,
        sketchy: false,
      }),
    ).toBe('コーク 360 +1,800');
  });

  it('names a back flip with a spin a rodeo, with the spin before the grab', () => {
    const rodeo = {
      halfTurns: 3,
      points: 2650,
      switchStance: true,
      grab: 'indy' as const,
      flip: 'back' as const,
      flips: 1,
      grind: null,
      press: null,
      seconds: 1,
      sketchy: false,
    };
    expect(trickText(rodeo)).toBe('スイッチ ロデオ 540 インディ +2,650');
  });

  it('names the grind first, as the feature and how the board sat on it', () => {
    const trick = {
      halfTurns: 2,
      points: 900,
      switchStance: false,
      grab: null,
      flip: null,
      flips: 0,
      press: null,
      seconds: 1,
      sketchy: false,
    };
    expect(trickText({ ...trick, grind: { kind: 'box', slide: false, press: null } })).toBe(
      'ボックス 50-50 360 +900',
    );
    expect(
      trickText({ ...trick, halfTurns: 0, grind: { kind: 'rail', slide: true, press: null } }),
    ).toBe('レール ボードスライド +900');
    expect(
      trickText({ ...trick, halfTurns: 0, grind: { kind: 'box', slide: false, press: 'tail' } }),
    ).toBe('ボックス テールプレス +900');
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
        press: null,
        seconds: 1,
        sketchy: false,
      }),
    ).toBe('テール +350');
  });
});

describe('press names', () => {
  const trick = {
    halfTurns: 0,
    points: 550,
    switchStance: false,
    grab: null,
    flip: null,
    flips: 0,
    grind: null,
    seconds: 1,
    sketchy: false,
  };

  it('names a press with its butter turns', () => {
    expect(trickText({ ...trick, press: { end: 'nose', halfTurns: 2, nollie: false } })).toBe(
      'ノーズプレス 360 バター +550',
    );
    expect(trickText({ ...trick, press: { end: 'tail', halfTurns: 0, nollie: false } })).toBe(
      'テールプレス +550',
    );
  });

  it('names a nollie before the air trick', () => {
    const nollie = { end: null, halfTurns: 0, nollie: true };
    expect(trickText({ ...trick, halfTurns: 1, press: nollie })).toBe('ノーリー 180 +550');
  });
});

describe('trickLine', () => {
  const grab = {
    kind: 'nose' as const,
    button: 'jump' as const,
    seconds: 0.3,
    holding: true,
    blocked: false,
  };

  it('names the grab while she holds it', () => {
    expect(trickLine(null, { grab: grab, flip: restingFlip(), grind: null, press: null })).toBe(
      'ノーズ',
    );
  });

  it('names the flip while she turns it, with the grab she holds', () => {
    const flipping = { ...restingFlip(), direction: 'front' as const, angle: 1 };
    expect(trickLine(null, { grab: restingGrab(), flip: flipping, grind: null, press: null })).toBe(
      'フロントフリップ',
    );
    expect(trickLine(null, { grab: grab, flip: flipping, grind: null, press: null })).toBe(
      'フロントフリップ ノーズ',
    );
  });

  it('names the grind while she is on it', () => {
    const grinding = { kind: 'rail' as const, slide: false, press: null };
    const live = { grab: restingGrab(), flip: restingFlip(), press: null };
    expect(trickLine(null, { ...live, grind: grinding })).toBe('レール 50-50');
    expect(trickLine(null, { ...live, grind: { ...grinding, press: 'nose' } })).toBe(
      'レール ノーズプレス',
    );
  });

  it('shows nothing once the grab is let go before the landing pays it', () => {
    expect(
      trickLine(null, {
        grab: { ...grab, holding: false },
        flip: restingFlip(),
        grind: null,
        press: null,
      }),
    ).toBe('');
  });

  it('names the press while she holds it on the snow', () => {
    const live = { grab: restingGrab(), flip: restingFlip(), grind: null };
    expect(trickLine(null, { ...live, press: 'tail' })).toBe('テールプレス');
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
      press: null,
      seconds: 1,
      sketchy: false,
    };
    expect(
      trickLine(trick, { grab: restingGrab(), flip: restingFlip(), grind: null, press: null }),
    ).toBe('ノーズ +320');
  });
});

describe('brakeLabel', () => {
  it('names the brake button GRAB only while she is in the air', () => {
    expect(brakeLabel('air')).toBe('GRAB');
    expect(brakeLabel('riding')).toBe('BRAKE');
    expect(brakeLabel('grind')).toBe('BRAKE');
    expect(brakeLabel('ready')).toBe('BRAKE');
  });
});

describe('trickName', () => {
  const base = {
    halfTurns: 2,
    points: 900,
    switchStance: false,
    grab: 'indy' as const,
    flip: null,
    flips: 0,
    grind: null,
    press: null,
    seconds: 1,
    sketchy: false,
  };

  it('names the trick without its points, so the same trick matches across a chain', () => {
    expect(trickName(base)).toBe('インディ 360');
    expect(trickName({ ...base, points: 450, sketchy: true })).toBe('インディ 360');
    expect(trickName({ ...base, switchStance: true })).toBe('スイッチ インディ 360');
  });
});

describe('flip count in the name', () => {
  const flipped = {
    halfTurns: 0,
    points: 2000,
    switchStance: false,
    grab: null,
    flip: 'back' as const,
    flips: 2,
    grind: null,
    press: null,
    seconds: 1,
    sketchy: false,
  };

  it('names a double or triple flip, so it is not taken for a repeat of a single', () => {
    expect(trickName(flipped)).toBe('ダブル バックフリップ');
    expect(trickName({ ...flipped, flips: 3 })).toBe('トリプル バックフリップ');
    expect(trickName({ ...flipped, flips: 1 })).toBe('バックフリップ');
    expect(trickName({ ...flipped, flip: 'front', halfTurns: 4 })).toBe('ダブル コーク 720');
  });
});

describe('scoreLine', () => {
  it('shows the multiplier next to the score while the chain has one', () => {
    expect(scoreLine(1240, 1.5)).toBe('1,240 ×1.5');
    expect(scoreLine(1240, 2.25)).toBe('1,240 ×2.25');
    expect(scoreLine(1240, 1)).toBe('1,240');
  });
});

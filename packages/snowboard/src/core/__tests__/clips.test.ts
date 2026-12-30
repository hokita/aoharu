import { describe, expect, it } from 'vitest';

import {
  CARVE_EASE_SECONDS,
  CLIPS,
  CROSS_FADE_SECONDS,
  carveWeights,
  clipFinished,
  easeCarve,
  fadeLevel,
  fadeSeconds,
  JUMP_TUCK_SECONDS,
  jumpTimeScale,
  LANDING_FADE_SECONDS,
  playback,
  READY_FADE_SECONDS,
  requestClip,
  startClips,
  transition,
} from '../clips.ts';
import { LANDED_SECONDS } from '../run.ts';

describe('clip switching', () => {
  it('starts in the riding stance unless told otherwise', () => {
    expect(startClips().clip).toBe('stance');
    expect(startClips('ready').clip).toBe('ready');
  });

  it('has the seven rider clips in button order, the standing ready pose last', () => {
    expect(CLIPS).toEqual([
      'stance',
      'carve_left',
      'carve_right',
      'jump',
      'landing',
      'fall',
      'ready',
    ]);
  });

  it('cross-fades over a fifth of a second', () => {
    expect(CROSS_FADE_SECONDS).toBe(0.2);
  });

  it('switches to the requested clip and counts the switch', () => {
    const state = requestClip(startClips(), 'carve_left');
    expect(state).toEqual({ clip: 'carve_left', switches: 1 });
  });

  it('keeps a looping clip running when it is asked for again', () => {
    const state = requestClip(startClips(), 'stance');
    expect(state).toEqual(startClips());
  });

  it('restarts a one-shot clip when it is asked for again', () => {
    const jumping = requestClip(startClips(), 'jump');
    expect(requestClip(jumping, 'jump')).toEqual({ clip: 'jump', switches: 2 });
  });

  it('chains a jump into the landing and the landing into the stance', () => {
    const landing = clipFinished(requestClip(startClips(), 'jump'), 'jump');
    expect(landing.clip).toBe('landing');
    expect(clipFinished(landing, 'landing').clip).toBe('stance');
  });

  it('holds the last frame of a fall', () => {
    const fallen = requestClip(startClips(), 'fall');
    expect(clipFinished(fallen, 'fall')).toBe(fallen);
  });

  it('ignores the end of a clip that is no longer playing', () => {
    const carving = requestClip(requestClip(startClips(), 'jump'), 'carve_right');
    expect(clipFinished(carving, 'jump')).toBe(carving);
  });

  it('loops the stance and carves, holds the jump and fall, and plays the landing once', () => {
    expect(CLIPS.map((clip) => playback(clip))).toEqual([
      'loop',
      'loop',
      'loop',
      'once-hold',
      'once',
      'once-hold',
      'loop',
    ]);
  });
});

describe('carve blending', () => {
  it('rides on the stance clip alone when the board runs flat', () => {
    expect(carveWeights(0)).toEqual({ stance: 1, carve_left: 0, carve_right: 0 });
  });

  it('shares the pose between stance and the carve on the side of the edge', () => {
    expect(carveWeights(-0.4)).toEqual({ stance: 0.6, carve_left: 0.4, carve_right: 0 });
    expect(carveWeights(0.75)).toEqual({ stance: 0.25, carve_left: 0, carve_right: 0.75 });
  });

  it('never weighs a clip past one or below zero', () => {
    expect(carveWeights(-3)).toEqual({ stance: 0, carve_left: 1, carve_right: 0 });
  });

  it('eases the edge it blends by over a fraction of a second', () => {
    expect(easeCarve(0, 1, CARVE_EASE_SECONDS)).toBeCloseTo(1 - Math.exp(-1), 5);
    expect(easeCarve(0.5, 0.5, 1)).toBe(0.5);
  });
});

describe('transition', () => {
  it('fades the whole riding family out when she takes off', () => {
    expect(transition('stance', 'jump')).toEqual({
      fadeIn: ['jump'],
      fadeOut: ['stance', 'carve_left', 'carve_right'],
    });
  });

  it('fades the riding family back in after landing', () => {
    expect(transition('landing', 'stance')).toEqual({
      fadeIn: ['stance', 'carve_left', 'carve_right'],
      fadeOut: ['landing'],
    });
  });

  it('plays a single carve clip on its own when one is picked directly', () => {
    expect(transition('stance', 'carve_left')).toEqual({
      fadeIn: ['carve_left'],
      fadeOut: ['stance', 'carve_right'],
    });
  });
});

describe('jump timing', () => {
  it('holds the tuck at the end of the jump clip however long she stays in the air', () => {
    expect(playback('jump')).toBe('once-hold');
  });

  it('plays the crouch and pop fast enough to reach the tuck by the top of a short ollie', () => {
    const climb = 3.2;
    const toTop = climb / 9.81 / Math.cos((12 * Math.PI) / 180);
    expect(jumpTimeScale(climb)).toBeCloseTo(JUMP_TUCK_SECONDS / toTop, 5);
  });

  it('plays the clip at its own speed on a big kicker air and never faster than three times', () => {
    expect(jumpTimeScale(9)).toBe(1);
    expect(jumpTimeScale(0)).toBe(3);
  });
});

describe('fadeLevel', () => {
  it('runs from 0 to 1 over the fade, flat at both ends', () => {
    expect(fadeLevel(0, 0.2)).toBe(0);
    expect(fadeLevel(0.1, 0.2)).toBeCloseTo(0.5, 6);
    expect(fadeLevel(0.2, 0.2)).toBe(1);
    expect(fadeLevel(0.5, 0.2)).toBe(1);
    expect(fadeLevel(0.01, 0.2)).toBeLessThan(0.01);
    expect(1 - fadeLevel(0.19, 0.2)).toBeLessThan(0.01);
  });
});

describe('fadeSeconds', () => {
  it('gives the landing a longer fade so the jump pose settles into it', () => {
    expect(fadeSeconds('jump', 'landing')).toBeCloseTo(LANDING_FADE_SECONDS, 6);
    expect(LANDING_FADE_SECONDS).toBeCloseTo(0.3, 6);
    expect(LANDING_FADE_SECONDS).toBeLessThan(LANDED_SECONDS);
  });

  it('turns her from standing into the ride over the slower start fade', () => {
    expect(fadeSeconds('ready', 'stance')).toBeCloseTo(READY_FADE_SECONDS, 6);
    expect(READY_FADE_SECONDS).toBeCloseTo(0.5, 6);
  });

  it('keeps the standard fade for every other switch', () => {
    for (const clip of CLIPS.filter((name) => name !== 'landing')) {
      expect(fadeSeconds('stance', clip)).toBe(CROSS_FADE_SECONDS);
    }
    expect(fadeSeconds(null, 'ready')).toBe(CROSS_FADE_SECONDS);
  });
});

import { describe, expect, it } from 'vitest';

import {
  CLIPS,
  CROSS_FADE_SECONDS,
  clipFinished,
  playback,
  requestClip,
  startClips,
} from '../clips.ts';

describe('clip switching', () => {
  it('starts in the riding stance', () => {
    expect(startClips().clip).toBe('stance');
  });

  it('has the six rider clips in button order', () => {
    expect(CLIPS).toEqual(['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall']);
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

  it('loops the stance and carves and plays the rest once', () => {
    expect(CLIPS.map((clip) => playback(clip))).toEqual([
      'loop',
      'loop',
      'loop',
      'once',
      'once',
      'once-hold',
    ]);
  });
});

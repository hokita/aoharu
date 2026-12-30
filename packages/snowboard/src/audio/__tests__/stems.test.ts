import { beforeAll, describe, expect, it } from 'vitest';

import { INTRO, LOOP, RENDER_ORDER, stemKey } from '../arrangement.ts';
import type { Stereo } from '../dsp/buffer.ts';
import { decibels, mixPhrase, peakOf, rmsOf } from '../mix.ts';
import { renderStem } from '../stems.ts';
import { PHRASE_SECONDS, SAMPLE_RATE } from '../theory.ts';

const PHRASE_FRAMES = Math.round(PHRASE_SECONDS * SAMPLE_RATE);
const CEILING_DB = -1;
let stems: Map<string, Stereo>;

beforeAll(() => {
  stems = new Map(RENDER_ORDER.map((stem) => [stemKey(stem), renderStem(stem)]));
});

describe('renderStem', () => {
  it('renders every stem as one phrase of finite stereo samples', () => {
    for (const [key, stem] of stems) {
      expect(stem.left.length, key).toBe(PHRASE_FRAMES);
      expect(stem.right.length, key).toBe(PHRASE_FRAMES);
      expect(stem.left.every(Number.isFinite), key).toBe(true);
      expect(stem.right.every(Number.isFinite), key).toBe(true);
    }
  });

  it('gives every stem audible sound', () => {
    for (const [key, stem] of stems) expect(decibels(rmsOf(stem)), key).toBeGreaterThan(-45);
  });

  it('renders the same samples every time', () => {
    const again = renderStem(RENDER_ORDER[0]);
    const first = stems.get(stemKey(RENDER_ORDER[0]));
    expect(again.left).toEqual(first?.left);
  });

  it('joins the end of a stem to its start without a click', () => {
    for (const [key, stem] of stems) {
      const jump = Math.abs(stem.left[0] - stem.left[PHRASE_FRAMES - 1]);
      expect(jump, key).toBeLessThan(0.2);
    }
  });
});

describe('the full mix', () => {
  it('never clips: every phrase peaks under -1 dBFS', () => {
    for (const phrase of [INTRO, ...LOOP]) {
      expect(decibels(peakOf(mixPhrase(phrase, stems))), phrase.section).toBeLessThan(CEILING_DB);
    }
  });

  it('sits at a steady level through the loop', () => {
    for (const phrase of LOOP.filter((each) => each.section !== 'break')) {
      const level = decibels(rmsOf(mixPhrase(phrase, stems)));
      expect(level, phrase.section).toBeGreaterThan(-22);
      expect(level, phrase.section).toBeLessThan(-12);
    }
  });

  it('keeps the intro and break quieter than the full sections but audible', () => {
    const full = decibels(rmsOf(mixPhrase(LOOP[0], stems)));
    for (const phrase of [INTRO, LOOP[4]]) {
      const level = decibels(rmsOf(mixPhrase(phrase, stems)));
      expect(level, phrase.section).toBeLessThan(full);
      expect(level, phrase.section).toBeGreaterThan(-30);
    }
  });
});

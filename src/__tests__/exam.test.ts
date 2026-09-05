import { describe, expect, it } from 'vitest';

import {
  EXAM_FACES,
  EXAM_GLYPHS,
  EXAM_SUFFIX,
  EXAM_THROW_LABEL,
  EXAM_TITLE,
  examBarText,
  examPasses,
  examRequiredRoll,
  FAILED_TEXT,
  PASSED_TEXT,
  UNIVERSITY_STAGE,
} from '../core/life/exam';
import { JOB_STAGE } from '../core/life/jobs';
import { ROULETTE_MAX } from '../core/life/state';

describe('UNIVERSITY_STAGE', () => {
  // 大学 is the stage immediately before 社会人, where 就職 happens.
  it('sits directly before the job stage', () => {
    expect(UNIVERSITY_STAGE).toBe(JOB_STAGE - 1);
  });
});

describe('EXAM_FACES', () => {
  // exam.ts cannot import ROULETTE_MAX — state.ts imports exam.ts, and the
  // pair would be a cycle — so it declares its own copy and this holds them
  // together, exactly as UNIVERSITY_STAGE is held to JOB_STAGE above.
  it('is the die the rest of the game throws', () => {
    expect(EXAM_FACES).toBe(ROULETTE_MAX);
  });
});

describe('examRequiredRoll', () => {
  it.each([
    [0, 6],
    [39, 6],
    [40, 5],
    [79, 5],
    [80, 4],
    [119, 4],
    [120, 3],
    [159, 3],
    [160, 2],
    [199, 2],
    [200, 1],
    [10_000, 1],
  ])('needs %i 賢さ to require a %i', (smart, required) => {
    expect(examRequiredRoll(smart)).toBe(required);
  });

  it('clamps into the die"s range at both ends', () => {
    expect(examRequiredRoll(-1000)).toBe(6);
    expect(examRequiredRoll(1e9)).toBe(1);
  });

  // Stats arrive off the network, so this must answer rather than throw.
  it.each([[Number.NaN], [Number.POSITIVE_INFINITY], [Number.NEGATIVE_INFINITY]])(
    'treats a non-finite %p as the hardest bar',
    (smart) => {
      expect(examRequiredRoll(smart)).toBe(6);
    },
  );

  it('never leaves 1..ROULETTE_MAX', () => {
    for (let smart = -400; smart <= 400; smart += 7) {
      const required = examRequiredRoll(smart);
      expect(Number.isInteger(required)).toBe(true);
      expect(required).toBeGreaterThanOrEqual(1);
      expect(required).toBeLessThanOrEqual(ROULETTE_MAX);
    }
  });
});

describe('examPasses', () => {
  it('passes at the bar, inclusive', () => {
    expect(examPasses(120, 3)).toBe(true);
    expect(examPasses(120, 2)).toBe(false);
  });

  it('lets 賢さ 200 pass on any face', () => {
    for (let roll = 1; roll <= ROULETTE_MAX; roll++) expect(examPasses(200, roll)).toBe(true);
  });

  it('lets 賢さ 0 pass only on a six', () => {
    expect(examPasses(0, 6)).toBe(true);
    expect(examPasses(0, 5)).toBe(false);
  });
});

describe('examBarText', () => {
  it('names the face the player must beat', () => {
    expect(examBarText(120)).toBe('3いじょうで合格');
  });
});

describe('EXAM_GLYPHS', () => {
  // Canvas text never reflows, so a character missing from the preload
  // sample renders in the fallback font for the whole session.
  it('covers every character the exam can draw', () => {
    const drawn =
      EXAM_TITLE +
      EXAM_THROW_LABEL +
      EXAM_SUFFIX +
      PASSED_TEXT +
      FAILED_TEXT +
      // Every bar the rule can print, so the digits and the connective are in.
      [0, 40, 80, 120, 160, 200].map(examBarText).join('');
    const missing = [...new Set(drawn)].filter((char) => !EXAM_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});

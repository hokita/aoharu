import { describe, expect, it } from 'vitest';

import { type LifeEvent, STAGES, TIERS, type Tier } from '../core/life/board';
import {
  drawRoninEvent,
  EXAM_FACES,
  EXAM_GLYPHS,
  EXAM_SUFFIX,
  EXAM_THROW_LABEL,
  EXAM_TITLE,
  examBarLine,
  examBarText,
  examPasses,
  examRequiredRoll,
  examRollText,
  FAILED_TEXT,
  PASSED_TEXT,
  RONIN_EVENTS,
  UNIVERSITY_STAGE,
} from '../core/life/exam';
import { JOB_STAGE } from '../core/life/jobs';
import { ROULETTE_MAX } from '../core/life/state';
import { applyEffects, START_STATS, score } from '../core/life/stats';

/** What one event does to the score, from the starting stats. */
const swing = (event: LifeEvent): number =>
  score(applyEffects(START_STATS, event.effects)) - score(START_STATS);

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

  it("clamps into the die's range at both ends", () => {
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

describe('examBarLine', () => {
  it('names the face that has to be cleared', () => {
    expect(examBarLine(3)).toBe('3いじょうで合格');
  });

  // The modal prints it from 賢さ, the result splash from the log's stored
  // `required` — one wording, two callers.
  it('is the wording examBarText prints', () => {
    expect(examBarText(120)).toBe(examBarLine(examRequiredRoll(120)));
  });
});

describe('examRollText', () => {
  it('names the face the die showed', () => {
    expect(examRollText(5)).toBe('5がでた');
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
      [0, 40, 80, 120, 160, 200].map(examBarText).join('') +
      // The result splash draws both of these off the log.
      [1, 2, 3, 4, 5, 6].map(examBarLine).join('') +
      [1, 2, 3, 4, 5, 6].map(examRollText).join('') +
      // The pool a failed exam sends the player into, drawn on the 大学 board.
      TIERS.flatMap((tier) => RONIN_EVENTS[tier].map((event) => event.label)).join('');
    const missing = [...new Set(drawn)].filter((char) => !EXAM_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});

describe('RONIN_EVENTS', () => {
  const best = (tier: Tier): number => Math.max(...RONIN_EVENTS[tier].map((event) => swing(event)));
  const worst = (tier: Tier): number =>
    Math.min(...RONIN_EVENTS[tier].map((event) => swing(event)));

  it.each(TIERS.map((tier) => [tier]))('gives %s several events to draw from', (tier) => {
    expect(RONIN_EVENTS[tier].length).toBeGreaterThanOrEqual(4);
  });

  it.each(TIERS.map((tier) => [tier]))(
    'labels every %s event and has it change something',
    (tier) => {
      for (const event of RONIN_EVENTS[tier]) {
        expect(event.label.length).toBeGreaterThan(0);
        expect(Object.keys(event.effects).length).toBeGreaterThan(0);
      }
    },
  );

  // The tier icon is the board's only signal, and a 浪人 walks the same
  // squares as a 大学生: a star that costs the run would make it a lie.
  it.each([['great'], ['good']] as const)('only helps on a %s square', (tier) => {
    for (const event of RONIN_EVENTS[tier]) expect(swing(event)).toBeGreaterThan(0);
  });

  it.each([['bad'], ['terrible']] as const)('only hurts on a %s square', (tier) => {
    for (const event of RONIN_EVENTS[tier]) expect(swing(event)).toBeLessThan(0);
  });

  it.each(TIERS.map((tier) => [tier]))('keeps every %s event to three effects', (tier) => {
    for (const event of RONIN_EVENTS[tier]) {
      expect(Object.keys(event.effects).length).toBeLessThanOrEqual(3);
    }
  });

  it('swings harder at the extremes than in the middle', () => {
    expect(best('great')).toBeGreaterThan(best('good'));
    expect(worst('terrible')).toBeLessThan(worst('bad'));
  });

  // The year the exam cost is a smaller life than the one it bought: 浪人
  // reaches less far than 大学 at both ends, and still further than the
  // 高校3年 it follows, so failing sets a player back without stranding them
  // on a board the rest of the game has outgrown.
  it('sits between 高校3年 and 大学 at both extremes', () => {
    const stageBest = (stage: number): number =>
      Math.max(...STAGES[stage].events.great.map((event) => swing(event)));
    const stageWorst = (stage: number): number =>
      Math.min(...STAGES[stage].events.terrible.map((event) => swing(event)));

    expect(best('great')).toBeLessThan(stageBest(UNIVERSITY_STAGE));
    expect(best('great')).toBeGreaterThan(stageBest(UNIVERSITY_STAGE - 1));
    expect(worst('terrible')).toBeGreaterThan(stageWorst(UNIVERSITY_STAGE));
    expect(worst('terrible')).toBeLessThan(stageWorst(UNIVERSITY_STAGE - 1));
  });
});

describe('drawRoninEvent', () => {
  it('picks the first event at the bottom of the range', () => {
    expect(drawRoninEvent('good', 0)).toBe(RONIN_EVENTS.good[0]);
  });

  it('picks the last event at the top of the range', () => {
    const pool = RONIN_EVENTS.good;
    expect(drawRoninEvent('good', 0.999999)).toBe(pool[pool.length - 1]);
  });

  // Math.random() never returns 1, but a draw off the network might.
  it('stays inside the pool for a draw of exactly 1', () => {
    const pool = RONIN_EVENTS.terrible;
    expect(drawRoninEvent('terrible', 1)).toBe(pool[pool.length - 1]);
  });

  it('reaches every event in the pool', () => {
    const pool = RONIN_EVENTS.great;
    const drawn = new Set(pool.map((_, i) => drawRoninEvent('great', (i + 0.5) / pool.length)));

    expect(drawn.size).toBe(pool.length);
  });
});

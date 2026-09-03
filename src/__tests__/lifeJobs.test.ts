import { describe, expect, it } from 'vitest';

import { STAGES, TIERS } from '../core/life/board';
import {
  canChoose,
  drawJobEvent,
  JOB_GLYPHS,
  JOB_STAGE,
  JOBS,
  type Job,
  jobById,
  requirementText,
} from '../core/life/jobs';
import { applyEffects, START_STATS, score } from '../core/life/stats';

const jobCases = JOBS.map((job) => [job.label, job] as const);

/** The best/worst score swing a pool can deal, from the starting stats. */
const swing = (pool: { effects: object }[], pick: (values: number[]) => number): number =>
  pick(pool.map((event) => score(applyEffects(START_STATS, event.effects)) - score(START_STATS)));

describe('JOBS', () => {
  it('is the six jobs, フリーター last and free', () => {
    expect(JOBS.map((job) => job.id)).toEqual([
      'doctor',
      'athlete',
      'artist',
      'model',
      'president',
      'freeter',
    ]);
    expect(JOBS[JOBS.length - 1].requirement).toBeNull();
  });

  it('gates every other job on a stat threshold', () => {
    for (const job of JOBS.slice(0, -1)) {
      expect(job.requirement).not.toBeNull();
    }
  });

  describe.each(jobCases)('%s events', (_label, job) => {
    it.each(TIERS.map((tier) => [tier]))('gives %s several events to draw from', (tier) => {
      expect(job.events[tier].length).toBeGreaterThanOrEqual(3);
    });

    // What the tier icon promises, same as the stage pools: the icon is the
    // only warning a player gets, so a pool that can contradict it makes the
    // board a liar.
    it.each([['great'], ['good']] as const)('only helps on a %s square', (tier) => {
      for (const event of job.events[tier]) {
        expect(score(applyEffects(START_STATS, event.effects))).toBeGreaterThan(score(START_STATS));
      }
    });

    it.each([['bad'], ['terrible']] as const)('only hurts on a %s square', (tier) => {
      for (const event of job.events[tier]) {
        expect(score(applyEffects(START_STATS, event.effects))).toBeLessThan(score(START_STATS));
      }
    });

    it.each(TIERS.map((tier) => [tier]))('keeps every %s event readable', (tier) => {
      for (const event of job.events[tier]) {
        expect(Object.keys(event.effects).length).toBeLessThanOrEqual(3);
        expect(event.label.length).toBeGreaterThan(0);
        // isRenderable's MAX_TEXT_LENGTH bound, measured the same way.
        expect([...event.label].length).toBeLessThanOrEqual(24);
      }
    });

    // 社会人 is the last stage and jobs replace its pools, so each job must
    // keep the stage-escalation promise the shared pools make: harder swings
    // than 高校3年 at both extremes.
    it('outswings 高校3年 at both extremes', () => {
      const school = STAGES[2].events;
      expect(swing(job.events.great, (v) => Math.max(...v))).toBeGreaterThan(
        swing(school.great, (v) => Math.max(...v)),
      );
      expect(swing(job.events.terrible, (v) => Math.min(...v))).toBeLessThan(
        swing(school.terrible, (v) => Math.min(...v)),
      );
    });
  });
});

describe('canChoose', () => {
  it('always allows フリーター', () => {
    expect(canChoose(jobById('freeter') as Job, START_STATS)).toBe(true);
  });

  it('gates a job on its threshold, inclusive', () => {
    const doctor = jobById('doctor') as Job;
    const min = doctor.requirement?.min ?? 0;

    expect(canChoose(doctor, { ...START_STATS, smart: min })).toBe(true);
    expect(canChoose(doctor, { ...START_STATS, smart: min - 1 })).toBe(false);
  });
});

describe('jobById', () => {
  it('finds every job by id', () => {
    for (const job of JOBS) {
      expect(jobById(job.id)).toBe(job);
    }
  });

  // Reached from isRenderable with values straight off the network.
  it('is total: null for unknown ids and non-strings', () => {
    for (const garbage of ['ninja', '', null, undefined, 3, {}, []]) {
      expect(jobById(garbage)).toBeNull();
    }
  });
});

describe('requirementText', () => {
  it('names the stat and threshold', () => {
    expect(requirementText(jobById('doctor') as Job)).toBe('賢さ300以上');
  });

  it('marks フリーター as unconditional', () => {
    expect(requirementText(jobById('freeter') as Job)).toBe('じょうけんなし');
  });
});

describe('drawJobEvent', () => {
  const doctor = (): Job => jobById('doctor') as Job;

  it('picks the first event at the bottom of the range', () => {
    expect(drawJobEvent(doctor(), 'good', 0)).toBe(doctor().events.good[0]);
  });

  // Math.random() never returns 1, but a draw off the network might.
  it('stays inside the pool for a draw of exactly 1', () => {
    const pool = doctor().events.good;
    expect(drawJobEvent(doctor(), 'good', 1)).toBe(pool[pool.length - 1]);
  });

  it('reaches every event in the pool', () => {
    const pool = doctor().events.terrible;
    const drawn = new Set(
      pool.map((_, i) => drawJobEvent(doctor(), 'terrible', (i + 0.5) / pool.length)),
    );

    expect(drawn.size).toBe(pool.length);
  });
});

describe('JOB_STAGE', () => {
  it('is the last stage — 就職 is the transition into 社会人', () => {
    expect(JOB_STAGE).toBe(STAGES.length - 1);
  });
});

describe('JOB_GLYPHS', () => {
  // Canvas text never reflows, so a character missing from the preload sample
  // renders in the fallback font for the whole session.
  it('covers every job label, requirement, and event label', () => {
    const text = JOBS.map(
      (job) =>
        job.label +
        requirementText(job) +
        TIERS.flatMap((tier) => job.events[tier].map((event) => event.label)).join(''),
    ).join('');
    const missing = [...new Set(text)].filter((char) => !JOB_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});

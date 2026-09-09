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
  it('is the eight jobs, フリーター last and free', () => {
    expect(JOBS.map((job) => job.id)).toEqual([
      'doctor',
      'lawyer',
      'researcher',
      'athlete',
      'artist',
      'model',
      'president',
      'freeter',
    ]);
    expect(JOBS[JOBS.length - 1].requirement).toBeNull();
    expect(JOBS[JOBS.length - 1].degree).toBe(false);
  });

  it('asks a degree of exactly the 賢さ careers', () => {
    expect(JOBS.filter((job) => job.degree).map((job) => job.id)).toEqual([
      'doctor',
      'lawyer',
      'researcher',
    ]);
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
    // than the stage before it (大学) at both extremes.
    it('outswings the stage before it at both extremes', () => {
      const before = STAGES[JOB_STAGE - 1].events;
      expect(swing(job.events.great, (v) => Math.max(...v))).toBeGreaterThan(
        swing(before.great, (v) => Math.max(...v)),
      );
      expect(swing(job.events.terrible, (v) => Math.min(...v))).toBeLessThan(
        swing(before.terrible, (v) => Math.min(...v)),
      );
    });
  });
});

describe('canChoose', () => {
  it('always allows フリーター', () => {
    expect(canChoose(jobById('freeter') as Job, START_STATS, true)).toBe(true);
  });

  it('gates a job on its threshold, inclusive', () => {
    const doctor = jobById('doctor') as Job;
    const min = doctor.requirement?.min ?? 0;

    expect(canChoose(doctor, { ...START_STATS, smart: min }, true)).toBe(true);
    expect(canChoose(doctor, { ...START_STATS, smart: min - 1 }, true)).toBe(false);
  });
});

describe('canChoose with a degree', () => {
  const doctor = jobById('doctor') as Job;
  const cleared = { ...START_STATS, smart: 350 };

  it('refuses a degree job to a player without one', () => {
    expect(canChoose(doctor, cleared, false)).toBe(false);
  });

  // A legacy document has no flag at all; absent is not a free pass.
  it('refuses one to a player whose flag was never written', () => {
    expect(canChoose(doctor, cleared, null)).toBe(false);
  });

  it('allows one to a graduate who also clears the stat', () => {
    expect(canChoose(doctor, cleared, true)).toBe(true);
  });

  it('still refuses a graduate who does not clear the stat', () => {
    expect(canChoose(doctor, { ...START_STATS, smart: 349 }, true)).toBe(false);
  });

  it('leaves the talent careers open to everyone', () => {
    const athlete = jobById('athlete') as Job;
    expect(canChoose(athlete, { ...START_STATS, sport: 140 }, false)).toBe(true);
    expect(canChoose(jobById('freeter') as Job, START_STATS, null)).toBe(true);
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
    expect(requirementText(jobById('president') as Job)).toBe('お金500以上');
  });

  it('marks フリーター as unconditional', () => {
    expect(requirementText(jobById('freeter') as Job)).toBe('じょうけんなし');
  });
});

describe('requirementText with a degree', () => {
  it('names both halves', () => {
    expect(requirementText(jobById('doctor') as Job)).toBe('賢さ350以上・学士');
  });

  it('leaves a talent career alone', () => {
    expect(requirementText(jobById('athlete') as Job)).toBe('運動140以上');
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

// What a 給料マス pays whoever crosses it. The point of the field is that the
// choice at 就職 gains long-term weight, so the numbers have to actually
// differ — and フリーター, the one job with no bar at all, has to be the
// cheapest way through 社会人.
describe('Job.salary', () => {
  it('pays every job a whole, positive wage', () => {
    for (const job of JOBS) {
      expect(Number.isInteger(job.salary), job.id).toBe(true);
      expect(job.salary, job.id).toBeGreaterThan(0);
    }
  });

  it('pays フリーター strictly least of all', () => {
    const freeter = JOBS.find((job) => job.id === 'freeter');
    if (!freeter) throw new Error('no freeter');

    for (const job of JOBS) {
      if (job.id !== 'freeter') expect(job.salary, job.id).toBeGreaterThan(freeter.salary);
    }
  });

  // A wage that rivalled 宝くじで一等 (+600) would make the walk itself the
  // whole game; a stage crosses only a handful of paydays, so each one has to
  // stay under a single great event.
  it('keeps a single payday smaller than the stage best great event', () => {
    const best = Math.max(
      ...STAGES[JOB_STAGE].events.great.map((event) => event.effects.money ?? 0),
    );

    for (const job of JOBS) expect(job.salary, job.id).toBeLessThan(best);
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

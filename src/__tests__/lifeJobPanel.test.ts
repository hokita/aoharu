import { describe, expect, it } from 'vitest';

import { JOBS } from '../core/life/jobs';
import { OverlayPanel } from '../ui/life/overlay';
import { JobPanel, jobChoices } from '../ui/life/panels/job';
import { fakeFxScene } from './support/fakeFxScene';
import { fakeButton, fakeOverlayParts, player } from './support/lifeBuilders';

function fakeRow() {
  return {
    button: Object.assign(fakeButton(), {
      alpha: 1,
      setAlpha(alpha: number) {
        this.alpha = alpha;
        return this;
      },
    }),
    label: {
      alpha: 1,
      setAlpha(alpha: number) {
        this.alpha = alpha;
        return this;
      },
    },
  };
}

function setup() {
  const parts = fakeOverlayParts();
  const rows = [fakeRow(), fakeRow()];
  const job = new JobPanel(new OverlayPanel(fakeFxScene().scene, parts, []), rows);
  return { parts, rows, job };
}

describe('jobChoices', () => {
  it('offers only the jobs the player qualifies for, in JOBS order', () => {
    const choices = jobChoices(player('ひろ'));

    expect(choices).toHaveLength(JOBS.length);
    expect(choices[JOBS.findIndex((job) => job.id === 'freeter')]).toBe(true);
    expect(choices[JOBS.findIndex((job) => job.id === 'doctor')]).toBe(false);
  });

  it('opens the 学士 jobs to a graduate who is smart enough', () => {
    const graduate = {
      ...player('ひろ'),
      graduated: true,
      stats: { ...player('ひろ').stats, smart: 999 },
    };

    expect(jobChoices(graduate)[JOBS.findIndex((job) => job.id === 'doctor')]).toBe(true);
  });
});

describe('JobPanel', () => {
  it('arms the jobs on offer and fades the rest', () => {
    const { rows, job } = setup();

    job.render([true, false]);

    expect(rows.map((row) => [row.button.interactive, row.button.alpha, row.label.alpha])).toEqual([
      [true, 1, 1],
      [false, 0.35, 0.5],
    ]);
    expect(rows[0].button.cursor).toBe(true);
  });

  it('shows the panel without arming rows it was not told to offer', () => {
    const { parts, rows, job } = setup();

    job.setActive(true);

    expect(parts.ui.visible).toBe(true);
    expect(rows.some((row) => row.button.interactive)).toBe(false);
  });

  it('disarms every row when it closes', () => {
    const { parts, rows, job } = setup();
    job.render([true, true]);
    job.setActive(true);

    job.setActive(false);

    expect(parts.ui.visible).toBe(false);
    expect(rows.some((row) => row.button.interactive)).toBe(false);
  });

  it('disarms every row on a pick, leaving the panel up', () => {
    const { parts, rows, job } = setup();
    job.render([true, true]);
    job.setActive(true);

    job.disarm();

    expect(parts.ui.visible).toBe(true);
    expect(rows.some((row) => row.button.interactive)).toBe(false);
  });
});

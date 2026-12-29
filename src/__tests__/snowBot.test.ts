import { describe, expect, it } from 'vitest';

import { botRun, botSteer } from '../core/snow/bot';
import { initialRide, type Ride, stepRide } from '../core/snow/ride';
import { STEP_MS } from '../core/snow/tuning';

function straightUntil(seed: number, at: (crashAtMs: number) => number): Ride {
  const path: Ride[] = [initialRide(seed)];
  while (!path[path.length - 1].crashed) path.push(stepRide(path[path.length - 1], 0, STEP_MS));
  const crashAtMs = (path.length - 1) * STEP_MS;
  return path[Math.round(at(crashAtMs) / STEP_MS)];
}

const FIFTY_RUNS_MS = 20_000;
const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[24] + sorted[25]) / 2;
};

describe('botSteer', () => {
  it('sees a crash 0.70 s ahead and turns, but not one 0.76 s ahead', () => {
    const crashAhead = (ms: number) => straightUntil(5, (crashAt) => crashAt - ms);
    expect(botSteer(crashAhead(700))).not.toBe(0);
    expect(botSteer(crashAhead(760))).toBe(0);
  });

  it('rides straight down an open runway', () => {
    expect(botSteer(initialRide(1))).toBe(0);
  });

  it('turns back toward the middle before the tree line', () => {
    expect(botSteer({ ...initialRide(1), x: 5, vx: 7 })).toBe(-1);
    expect(botSteer({ ...initialRide(1), x: -5, vx: -7 })).toBe(1);
  });
});

describe('botRun', () => {
  it('ends a run with a crash and a distance', () => {
    const run = botRun(3);
    expect(run.crashed).toBe(true);
    expect(run.metres).toBeGreaterThan(0);
    expect(run.seconds).toBeGreaterThan(0);
  });

  it(
    'lands the median new-player run between 600 and 1,500 m over seeds 1-50',
    () => {
      const runs = SEEDS.map(botRun);
      const m = median(runs.map((run) => run.metres));
      expect(m).toBeGreaterThanOrEqual(600);
      expect(m).toBeLessThanOrEqual(1500);
      expect(Math.min(...runs.map((run) => run.seconds))).toBeGreaterThanOrEqual(40);
    },
    FIFTY_RUNS_MS,
  );
});

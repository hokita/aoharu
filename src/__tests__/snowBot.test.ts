import { describe, expect, it } from 'vitest';

import { BOT_DECIDE_MS, BOT_HORIZON_MS, botRun, botSteer } from '../core/snow/bot';
import { initialRide } from '../core/snow/ride';

describe('botSteer', () => {
  it('reacts like a person, not a perfect player', () => {
    expect(BOT_DECIDE_MS).toBe(250);
    expect(BOT_HORIZON_MS).toBe(750);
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
});

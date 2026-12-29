import { describe, expect, it } from 'vitest';
import { HARNESS_SNOW_BOARD } from '../../tools/harness/snowBoards';
import {
  AIR_SHOT_MS,
  kickerRide,
  LANDED_SHOT_MS,
  missedLandingRide,
  RAMP_SHOT_MS,
  SPIN_HOLD_MS,
  SPIN_SAFE_SHOT_MS,
  SPIN_SHOT_MS,
} from '../../tools/harness/snowRides';
import { SLOPE_SHOTS } from '../../tools/harness/snowScenarios';
import { SNOW_SEEDS } from '../../tools/harness/snowSeeds';
import { chunkIndexAt } from '../core/snow/course';
import { rampAt } from '../core/snow/ramps';
import { scoreOf } from '../core/snow/ride';
import { trickReadout } from '../core/snow/tricks';

describe('harness kicker rides', () => {
  it('shows the rider in the air for the air shot', () => {
    const ride = kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS);
    expect(ride.air).not.toBeNull();
    expect(ride.y).toBeGreaterThan(1);
    expect(ride.crashed).toBe(false);
  });

  it('shows a kicker 10 to 20 m ahead for the ramp shot', () => {
    const ride = kickerRide(SNOW_SEEDS.jumps, RAMP_SHOT_MS);
    const index = chunkIndexAt(ride.z);
    const ahead = [0, 1]
      .map((offset) => rampAt(SNOW_SEEDS.jumps, index + offset))
      .find((ramp) => ramp !== null && ramp.z > ride.z);
    expect(ride.air).toBeNull();
    expect(ride.crashed).toBe(false);
    expect((ahead?.z ?? 0) - ride.z).toBeGreaterThan(10);
    expect((ahead?.z ?? 0) - ride.z).toBeLessThan(20);
  });

  it('is the same ride every time', () => {
    expect(kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS)).toEqual(
      kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS),
    );
  });
});

describe('harness spin rides', () => {
  const spun = (ms: number) => kickerRide(SNOW_SEEDS.jumps, ms, SPIN_HOLD_MS);

  it('shows a 360 still turning, then safe, then landed with its bonus', () => {
    expect(trickReadout(spun(SPIN_SHOT_MS))).toEqual({ text: '360', tone: 'turning' });
    expect(trickReadout(spun(SPIN_SAFE_SHOT_MS))).toEqual({ text: '360', tone: 'safe' });
    expect(trickReadout(spun(LANDED_SHOT_MS))).toEqual({ text: '360 +20 m', tone: 'landed' });
  });

  it('ends the missed-landing shot on a landing caught mid-spin', () => {
    const ride = missedLandingRide(SNOW_SEEDS.jumps);
    expect(ride).toMatchObject({ crashed: true, air: null });
    expect(ride.missed).not.toBeNull();
  });

  it('keeps the plain air shot straight', () => {
    expect(kickerRide(SNOW_SEEDS.jumps, AIR_SHOT_MS).air?.spin).toBe(0);
  });
});

describe('harness result boards', () => {
  const fifth = HARNESS_SNOW_BOARD[HARNESS_SNOW_BOARD.length - 1].score;
  const boardOf = (name: 'snow-result-tricks' | 'snow-result-missed') => {
    const shot = SLOPE_SHOTS[name];
    if (shot?.board === undefined || 'status' in shot.board)
      throw new Error(`${name} has no board`);
    return { ...shot.board, score: scoreOf(shot.ride) };
  };

  it('highlights the own row exactly when the shown run beats the fifth place', () => {
    const ranked = boardOf('snow-result-tricks');
    const unranked = boardOf('snow-result-missed');

    expect(ranked.score).toBeGreaterThan(fifth);
    expect(ranked.highlight?.score).toBe(ranked.score);
    expect(ranked.entries).toHaveLength(5);
    expect(ranked.entries.some((entry) => entry.score === ranked.score)).toBe(true);
    expect(unranked.score).toBeLessThan(fifth);
    expect(unranked.highlight).toBeUndefined();
  });
});

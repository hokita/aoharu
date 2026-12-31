import { describe, expect, it } from 'vitest';

import {
  initialTier,
  lowerTier,
  restartTierWatch,
  startTierWatch,
  TIERS,
  type Tier,
  type TierWatch,
  WARM_UP_SECONDS,
  watchesFrames,
  watchFrame,
} from '../quality.ts';

describe('initialTier', () => {
  it('starts phones on medium', () => {
    expect(initialTier({ coarsePointer: true })).toBe('medium');
  });

  it('starts desktops on high', () => {
    expect(initialTier({ coarsePointer: false })).toBe('high');
  });
});

describe('lowerTier', () => {
  it('steps down one tier and stops at low', () => {
    expect(lowerTier('high')).toBe('medium');
    expect(lowerTier('medium')).toBe('low');
    expect(lowerTier('low')).toBe('low');
  });
});

describe('TIERS', () => {
  it('only ever lowers cost going down', () => {
    const order = [TIERS.high, TIERS.medium, TIERS.low];
    for (const [better, worse] of [
      [order[0], order[1]],
      [order[1], order[2]],
    ]) {
      expect(worse.pixelRatio).toBeLessThan(better.pixelRatio);
      expect(worse.shadowMapSize).toBeLessThanOrEqual(better.shadowMapSize);
    }
    expect(TIERS.low).not.toHaveProperty('outline');
  });
});

describe('watchesFrames', () => {
  it('ignores frame times until physics is ready, so the WASM compile cannot drop a tier', () => {
    expect(watchesFrames({ physicsReadyAt: null, now: 60 })).toBe(false);
  });

  it('waits out a warm-up after physics is ready, then watches', () => {
    expect(watchesFrames({ physicsReadyAt: 10, now: 10 })).toBe(false);
    expect(watchesFrames({ physicsReadyAt: 10, now: 10 + WARM_UP_SECONDS - 0.01 })).toBe(false);
    expect(watchesFrames({ physicsReadyAt: 10, now: 10 + WARM_UP_SECONDS })).toBe(true);
  });
});

describe('lens flare by tier', () => {
  it('shows the flare on high and medium and drops it on low', () => {
    expect([TIERS.high.flare, TIERS.medium.flare, TIERS.low.flare]).toEqual([true, true, false]);
  });
});

describe('sun shadows by tier', () => {
  it('casts real shadows on high and medium and falls back to a blob on low', () => {
    expect([TIERS.high.shadows, TIERS.medium.shadows, TIERS.low.shadows]).toEqual([
      true,
      true,
      false,
    ]);
  });
  it('adds snow glints only on the high tier', () => {
    expect([TIERS.high.glints, TIERS.medium.glints, TIERS.low.glints]).toEqual([
      true,
      false,
      false,
    ]);
  });
});

describe('spray pool by tier', () => {
  it('keeps 800 puffs on high, 400 on medium and 150 on low, emits fewer, drops the plume and shortens the tracks lower down', () => {
    expect([TIERS.high.sprayPool, TIERS.medium.sprayPool, TIERS.low.sprayPool]).toEqual([
      800, 400, 150,
    ]);
    expect([TIERS.high.sprayShare, TIERS.medium.sprayShare, TIERS.low.sprayShare]).toEqual([
      1, 0.8, 0.5,
    ]);
    expect([TIERS.high.plume, TIERS.medium.plume, TIERS.low.plume]).toEqual([true, true, false]);
    expect([TIERS.high.trackSeconds, TIERS.medium.trackSeconds, TIERS.low.trackSeconds]).toEqual([
      8, 8, 4,
    ]);
  });
});

function play(watch: TierWatch, fps: number, seconds: number): TierWatch {
  let state = watch;
  for (let t = 0; t < seconds; t += 1 / fps) state = watchFrame(state, 1 / fps);
  return state;
}

function ride(watch: TierWatch, fpsOn: Record<Tier, number>, seconds: number): TierWatch {
  let state = watch;
  for (let t = 0; t < seconds; t += 1 / fpsOn[state.tier]) {
    state = watchFrame(state, 1 / fpsOn[state.tier]);
  }
  return state;
}

describe('watchFrame', () => {
  it('keeps the tier through a half-second stall', () => {
    let watch = play(startTierWatch('medium'), 60, 3);
    watch = play(watch, 30, 0.5);
    watch = play(watch, 60, 3);
    expect(watch.tier).toBe('medium');
  });

  it('ignores a single long frame such as a tab switch or a resume', () => {
    let watch = play(startTierWatch('high'), 60, 1);
    watch = watchFrame(watch, 3);
    watch = play(watch, 60, 1);
    expect(watch.tier).toBe('high');
  });

  it('drops a tier when every frame is slow, so a badly overloaded device still recovers', () => {
    expect(play(startTierWatch('high'), 3, 3).tier).toBe('medium');
  });

  it('drops one tier after two seconds under 55 fps, and stops at low', () => {
    const start = startTierWatch('high');
    expect(play(start, 40, 1.6).tier).toBe('high');
    expect(play(start, 40, 2.1).tier).toBe('medium');
    expect(ride(start, { high: 40, medium: 46, low: 52 }, 30).tier).toBe('low');
  });

  it('undoes a drop that does not raise the frame rate, as on a display capped at 30 Hz', () => {
    const capped = { high: 30, medium: 30, low: 30 };
    const dropped = ride(startTierWatch('medium'), capped, 2.5);
    expect(dropped.tier).toBe('low');
    expect(ride(dropped, capped, 30).tier).toBe('medium');
  });

  it('tries the lowest tier before deciding the rendering is not the limit', () => {
    expect(ride(startTierWatch('high'), { high: 40, medium: 42, low: 60 }, 30).tier).toBe('low');
    expect(ride(startTierWatch('high'), { high: 30, medium: 30, low: 30 }, 30).tier).toBe('high');
  });

  it('keeps a drop that raises the frame rate, as on a slow GPU', () => {
    expect(ride(startTierWatch('medium'), { high: 30, medium: 40, low: 60 }, 30).tier).toBe('low');
    expect(ride(startTierWatch('medium'), { high: 50, medium: 54, low: 59 }, 30).tier).toBe('low');
  });

  it('starts the count again when the frame rate sits between the two thresholds', () => {
    let watch = play(startTierWatch('medium'), 40, 1.5);
    watch = play(watch, 56, 0.5);
    watch = play(watch, 40, 1.5);
    expect(watch.tier).toBe('medium');
  });

  it('raises the tier back after ten seconds over 58 fps, once a run', () => {
    const dropped = play(startTierWatch('high'), 40, 2.1);
    expect(play(dropped, 60, 9).tier).toBe('medium');
    const raised = play(dropped, 60, 11);
    expect(raised.tier).toBe('high');
    const droppedAgain = play(raised, 40, 2.1);
    expect(droppedAgain.tier).toBe('medium');
    expect(play(droppedAgain, 60, 30).tier).toBe('medium');
  });

  it('allows one more raise after a restart, keeping the tier and the ceiling', () => {
    const raised = play(play(startTierWatch('high'), 40, 2.1), 60, 11);
    const droppedAgain = play(raised, 40, 2.1);
    const restarted = restartTierWatch(droppedAgain);
    expect(restarted.tier).toBe('medium');
    expect(play(restarted, 60, 11).tier).toBe('high');
    expect(play(restartTierWatch(startTierWatch('medium')), 60, 30).tier).toBe('medium');
  });

  it('never raises a tier above the one the run started on', () => {
    expect(play(startTierWatch('medium'), 60, 30).tier).toBe('medium');
  });
});

import { describe, expect, it } from 'vitest';

import {
  applyPixelRatio,
  nextPixelRatio,
  QUALITY_WINDOW,
  type Quality,
  qualityStart,
  renderTier,
  stageSettings,
  stepQuality,
} from '../snow3d/quality';

const frames = (ms: number, count = QUALITY_WINDOW) => Array.from({ length: count }, () => ms);
const SETTLE = 200;

describe('nextPixelRatio', () => {
  it('steps 2 down to 1.5, then to 1, when frames stay over 22 ms', () => {
    expect(nextPixelRatio(frames(25), 2)).toBe(1.5);
    expect(nextPixelRatio(frames(25), 1.5)).toBe(1);
    expect(nextPixelRatio(frames(25), 1)).toBe(1);
  });

  it('keeps the ratio while frames are fast enough', () => {
    expect(nextPixelRatio(frames(16.7), 2)).toBe(2);
    expect(nextPixelRatio(frames(22), 2)).toBe(2);
  });

  it('needs 90 of the 120 frames over 22 ms, so a short slow patch or a few hitches do not count', () => {
    expect(nextPixelRatio([...frames(16.7, 81), ...frames(33.3, 39)], 2)).toBe(2);
    expect(nextPixelRatio([...frames(16.7, 116), ...frames(180, 4)], 2)).toBe(2);
    expect(nextPixelRatio([...frames(16.7, 31), ...frames(33.3, 89)], 2)).toBe(2);
    expect(nextPixelRatio([...frames(16.7, 30), ...frames(33.3, 90)], 2)).toBe(1.5);
  });

  it('waits for a full 120-frame window', () => {
    expect(nextPixelRatio(frames(40, QUALITY_WINDOW - 1), 2)).toBe(2);
  });

  it('starts a phone whose screen is between the steps on the next step down', () => {
    expect(nextPixelRatio(frames(25), 1.75)).toBe(1.5);
    expect(nextPixelRatio(frames(25), 1.25)).toBe(1);
  });

  it('never raises a screen that already starts below 1', () => {
    expect(nextPixelRatio(frames(25), 0.5)).toBe(0.5);
    expect(nextPixelRatio(frames(25), 0.8)).toBe(0.8);
  });
});

describe('stepQuality', () => {
  const run = (dts: number[], start = qualityStart(2)) =>
    dts.reduce((state, dt) => stepQuality(state, dt), start);

  it('drops one step after 120 slow frames and never goes back up', () => {
    const slow = run(frames(30));
    expect(slow.ratio).toBe(1.5);
    const fast = run(frames(10, QUALITY_WINDOW * 3), slow);
    expect(fast.ratio).toBe(1.5);
  });

  it('measures a fresh window after each drop and steps again while the drop helps', () => {
    expect(run(frames(30, QUALITY_WINDOW + 10)).ratio).toBe(1.5);
    expect(run([...frames(30), SETTLE, ...frames(25)]).ratio).toBe(1);
  });

  it('goes back to the full ratio and stays there on a steady 30 fps cap, where dropping gains nothing', () => {
    const capped = run([...frames(1000 / 30), SETTLE, ...frames(1000 / 30)]);
    expect(capped.ratio).toBe(2);
    expect(run(frames(1000 / 30, QUALITY_WINDOW * 5), capped).ratio).toBe(2);
  });

  it('keeps a drop that made frames faster even if they are still a little slow', () => {
    expect(run([...frames(40), SETTLE, ...frames(30)]).ratio).toBe(1);
    expect(run([...frames(40), SETTLE, ...frames(20)]).ratio).toBe(1.5);
  });

  it('ignores the long gap after a hidden tab comes back', () => {
    expect(run([...frames(16.7, QUALITY_WINDOW - 1), 2000]).ratio).toBe(2);
  });
});

describe('applyPixelRatio', () => {
  const fakeStage = (pixelRatio: number) => {
    const calls: number[] = [];
    return {
      calls,
      stats: () => ({ pixelRatio }),
      setPixelRatio: (ratio: number) => {
        calls.push(ratio);
      },
    };
  };

  it('sets the stage to the frame ratio when it differs', () => {
    const stage = fakeStage(2);
    applyPixelRatio(stage, 1.5);
    expect(stage.calls).toEqual([1.5]);
  });

  it('leaves the stage alone when the ratio is unchanged', () => {
    const stage = fakeStage(1.5);
    applyPixelRatio(stage, 1.5);
    expect(stage.calls).toEqual([]);
  });
});

describe('stageSettings', () => {
  it('caps the ratio at 2 and antialiases screens that start at 2 or more', () => {
    expect(stageSettings(3)).toEqual({ pixelRatio: 2, antialias: true });
    expect(stageSettings(1)).toEqual({ pixelRatio: 1, antialias: false });
  });

  it('keeps the device antialias when a lower start ratio is forced, like a phone that stepped down', () => {
    expect(stageSettings(2, 1)).toEqual({ pixelRatio: 1, antialias: true });
  });
});

describe('stepQuality with shadows', () => {
  const run = (dts: number[], start: Quality) =>
    dts.reduce((state, dt) => stepQuality(state, dt), start);
  const shadowed = () => qualityStart(2, { shadows: true });

  it('tries shadows off at the full ratio when dropping to 1.5 gained nothing', () => {
    const tried = run([...frames(25), SETTLE, ...frames(25)], shadowed());
    expect([tried.ratio, tried.shadowsOff, tried.settled]).toEqual([2, true, false]);
  });

  it('keeps shadows off when that made frames faster', () => {
    const kept = run([...frames(25), SETTLE, ...frames(25), SETTLE, ...frames(16.7)], shadowed());
    expect([kept.ratio, kept.shadowsOff, kept.settled]).toEqual([2, true, false]);
  });

  it('goes back to the full ratio with shadows and stays when neither step helped', () => {
    const settled = run([...frames(25), SETTLE, ...frames(25), SETTLE, ...frames(25)], shadowed());
    expect([settled.ratio, settled.shadowsOff, settled.settled]).toEqual([2, false, true]);
  });

  it('settles on a failed drop without trying shadows when the look has none', () => {
    const plain = run([...frames(25), SETTLE, ...frames(25)], qualityStart(2));
    expect([plain.ratio, plain.shadowsOff, plain.settled]).toEqual([2, false, true]);
  });

  it('turns shadows off on a slow screen that already starts at the lowest ratio', () => {
    const tried = run(frames(25), qualityStart(1, { shadows: true }));
    expect([tried.ratio, tried.shadowsOff, tried.settled]).toEqual([1, true, false]);
  });

  it('gives shadows back and settles when turning them off at the lowest ratio gained nothing', () => {
    const settled = run([...frames(25), SETTLE, ...frames(25)], qualityStart(1, { shadows: true }));
    expect([settled.ratio, settled.shadowsOff, settled.settled]).toEqual([1, false, true]);
  });

  it('turns shadows off at ratio 1 when frames turn slow again after the drops', () => {
    const steps = [
      ...frames(25),
      SETTLE,
      ...frames(20),
      ...frames(25),
      SETTLE,
      ...frames(15),
      ...frames(25),
    ];
    const last = run(steps, shadowed());
    expect([last.ratio, last.shadowsOff]).toEqual([1, true]);
  });

  it('ignores the first frame after a change, where the new tier settles in', () => {
    const dropped = run(frames(25), shadowed());
    expect(stepQuality(dropped, SETTLE).frames).toEqual([]);
    expect(stepQuality(stepQuality(dropped, SETTLE), 16.7).frames).toEqual([16.7]);
  });
});

describe('renderTier', () => {
  it('maps each ratio to its shadow map and material', () => {
    expect(renderTier(2, false)).toEqual({ ratio: 2, shadowMap: 1024, standard: true });
    expect(renderTier(1.5, false)).toEqual({ ratio: 1.5, shadowMap: 512, standard: true });
    expect(renderTier(1, false)).toEqual({ ratio: 1, shadowMap: 512, standard: false });
  });

  it('leaves shadows to the shadows-off step, so a 1x screen starts with them', () => {
    expect(renderTier(1, true)).toEqual({ ratio: 1, shadowMap: 0, standard: false });
  });

  it('keeps Standard but drops shadows when the quality trial turned them off', () => {
    expect(renderTier(2, true)).toEqual({ ratio: 2, shadowMap: 0, standard: true });
  });
});

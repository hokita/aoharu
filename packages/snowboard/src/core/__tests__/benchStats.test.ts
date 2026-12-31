import { describe, expect, it } from 'vitest';

import {
  type BenchFrame,
  frameStrip,
  growthText,
  newestProgram,
  summarizePass,
} from '../benchStats.ts';

const steady = (seconds: number, ms = 1000 / 60): BenchFrame[] => {
  const frames: BenchFrame[] = [];
  for (let at = 0; at < seconds; at += ms / 1000) frames.push({ at, ms });
  return frames;
};

describe('summarizePass', () => {
  it('reads 60 fps and on-time percentiles for a steady run', () => {
    const summary = summarizePass(steady(10), 10);
    expect(summary.minFps).toBe(60);
    expect(summary.p95).toBeCloseTo(16.7, 1);
    expect(summary.over25).toEqual([]);
  });

  it('names when frames ran long, over 25 ms and over 33 ms', () => {
    const frames = steady(10);
    frames[300] = { at: 5, ms: 30 };
    frames[480] = { at: 8, ms: 52 };
    const summary = summarizePass(frames, 10);
    expect(summary.over25).toEqual([5, 8]);
    expect(summary.over33).toEqual([8]);
    expect(summary.p99).toBeLessThan(30);
  });

  it('finds the slowest half second as the run minimum', () => {
    const frames = [...steady(4), ...steady(0.5, 1000 / 30).map((f) => ({ ...f, at: f.at + 4 }))];
    expect(summarizePass(frames, 10).minFps).toBe(30);
  });
});

describe('summarizePass at the end of a pass', () => {
  it('leaves the window the closing frame starts out of the lowest fps', () => {
    const frames = [...steady(10), { at: 10.01, ms: 1000 / 30 }];
    expect(summarizePass(frames, 10).minFps).toBe(60);
  });
});

describe('summarizePass with shader compiles', () => {
  it('leaves frames that compiled a shader out of the timings and counts them apart', () => {
    const frames = steady(10);
    frames[300] = { at: 5, ms: 80, compiled: true };
    const summary = summarizePass(frames, 10);
    expect(summary.compiles).toBe(1);
    expect(summary.over33).toEqual([]);
    expect(summary.minFps).toBe(60);
  });
});

describe('frameStrip', () => {
  it('keeps the longest frame of each slice of the run', () => {
    const frames = steady(2);
    frames[70] = { at: frames[70]?.at ?? 0, ms: 40 };
    const strip = frameStrip(frames, 2, 4);
    expect(strip).toHaveLength(4);
    expect(strip[2]).toBe(40);
    expect(strip[0]).toBeCloseTo(16.7, 1);
  });
});

describe('growthText', () => {
  it('shows each count at the start and the end of the pass', () => {
    const first = { geometries: 40, textures: 12, programs: 20, draws: 30, trail: 0 };
    const last = { geometries: 44, textures: 12, programs: 20, draws: 31, trail: 96 };
    expect(growthText([first, last])).toBe(
      'geometries 40→44 · textures 12→12 · programs 20→20 · draws 30→31 · trail 0→96',
    );
  });
});

describe('newestProgram', () => {
  it('is the highest id among the programs in use', () => {
    expect(newestProgram([{ id: 3 }, { id: 9 }, { id: 5 }])).toBe(9);
  });

  it('rises when a material swaps to a fresh program even though the count stays the same', () => {
    const before = newestProgram([{ id: 1 }, { id: 2 }]);
    const after = newestProgram([{ id: 1 }, { id: 3 }]);
    expect(after).toBeGreaterThan(before);
  });

  it('is zero with no programs', () => {
    expect(newestProgram([])).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';

import { debugLine, debugReadout, FPS_START, stepFps } from '../core/snow/debugStats';

describe('stepFps', () => {
  it('counts the frames drawn in each second', () => {
    let meter = FPS_START;
    for (let i = 0; i < 61; i++) meter = stepFps(meter, 1000 / 60);
    expect(meter.fps).toBe(60);
  });

  it('shows 30 when frames take twice as long', () => {
    let meter = FPS_START;
    for (let i = 0; i < 31; i++) meter = stepFps(meter, 1000 / 30);
    expect(meter.fps).toBe(30);
  });

  it('keeps the longest frame of the last second, so one hitch shows', () => {
    let meter = FPS_START;
    for (let i = 0; i < 44; i++) meter = stepFps(meter, i === 20 ? 300 : 1000 / 60);
    expect(meter.worstMs).toBe(300);
    for (let i = 0; i < 61; i++) meter = stepFps(meter, 1000 / 60);
    expect(meter.worstMs).toBe(17);
  });

  it('shows nothing until the first second has passed', () => {
    expect(stepFps(FPS_START, 16).fps).toBeNull();
  });
});

describe('debugLine', () => {
  it('reads fps, the longest frame, pixel ratio, draw calls and triangles', () => {
    expect(
      debugLine({ fps: 58, worstMs: 31 }, { pixelRatio: 1.5, calls: 7, triangles: 7236 }),
    ).toBe('58 fps · 31 ms max · 1.5x · 7 calls · 7.2k tris');
  });

  it('says it is still measuring before the first second', () => {
    expect(debugLine({ fps: null, worstMs: null }, { pixelRatio: 2, calls: 0, triangles: 0 })).toBe(
      '— fps · — ms max · 2x · 0 calls · 0.0k tris',
    );
  });
});

describe('debugReadout', () => {
  const reading = { fps: 60, worstMs: 17 };
  const stats = { pixelRatio: 2, calls: 9, triangles: 8000 };

  it('shows the line only with ?debug=true', () => {
    expect(debugReadout('?debug=true', reading, stats)).toBe(
      '60 fps · 17 ms max · 2x · 9 calls · 8.0k tris',
    );
  });

  it('shows nothing to players without the flag, or with any other value', () => {
    expect(debugReadout('', reading, stats)).toBeNull();
    expect(debugReadout('?debug=false', reading, stats)).toBeNull();
    expect(debugReadout('?debug=1', reading, stats)).toBeNull();
    expect(debugReadout('?s=snow-run', reading, stats)).toBeNull();
  });
});

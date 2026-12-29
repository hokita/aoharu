import { describe, expect, it } from 'vitest';

import { debugLine, FPS_START, stepFps } from '../core/snow/debugStats';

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

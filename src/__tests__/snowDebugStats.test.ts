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

  it('shows nothing until the first second has passed', () => {
    expect(stepFps(FPS_START, 16).fps).toBeNull();
  });
});

describe('debugLine', () => {
  it('reads fps, pixel ratio, draw calls and triangles', () => {
    expect(debugLine(58, { pixelRatio: 1.5, calls: 7, triangles: 7236 })).toBe(
      '58 fps · 1.5x · 7 calls · 7.2k tris',
    );
  });

  it('says it is still measuring before the first second', () => {
    expect(debugLine(null, { pixelRatio: 2, calls: 0, triangles: 0 })).toBe(
      '— fps · 2x · 0 calls · 0.0k tris',
    );
  });
});

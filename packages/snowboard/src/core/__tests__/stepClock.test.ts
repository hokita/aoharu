import { describe, expect, it } from 'vitest';

import { createStepClock, statsLines } from '../stepClock.ts';

describe('createStepClock', () => {
  it('reports the mean and worst step time since the last take, then starts over', () => {
    const clock = createStepClock();
    clock.record(0.1);
    clock.record(0.5);
    clock.record(0.3);
    expect(clock.take()).toEqual({ mean: 0.3, worst: 0.5 });
    expect(clock.take()).toBeNull();
  });
});

describe('statsLines', () => {
  const sample = { fps: 60, calls: 11, triangles: 52_040 };

  it('puts the physics step time on its own line when the game is stepping physics', () => {
    expect(statsLines({ ...sample, physics: { mean: 0.123, worst: 0.48 } }, 'high')).toEqual([
      '60 fps · 11 draws · 52.0k tris · high',
      'physics 0.12 ms · max 0.48',
    ]);
  });

  it('leaves physics out when nothing was stepped', () => {
    expect(statsLines({ ...sample, physics: null }, 'low')).toEqual([
      '60 fps · 11 draws · 52.0k tris · low',
    ]);
  });
});

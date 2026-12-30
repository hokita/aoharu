import { describe, expect, it } from 'vitest';

import { createStepClock, statsLines } from '../stepClock.ts';

describe('createStepClock', () => {
  it('reports the mean and worst step time since the last take, then starts over', () => {
    const clock = createStepClock();
    clock.record(0.1);
    clock.record(0.5);
    clock.record(0.3);
    expect(clock.take()).toEqual({ mean: 0.3, worst: 0.5, runWorst: 0.5 });
    expect(clock.take()).toBeNull();
  });

  it('keeps the worst step of the whole run across takes', () => {
    const clock = createStepClock();
    clock.record(2.1);
    clock.take();
    clock.record(0.2);
    expect(clock.take()).toEqual({ mean: 0.2, worst: 0.2, runWorst: 2.1 });
  });

  it('starts the run maximum over on restart', () => {
    const clock = createStepClock();
    clock.record(2.1);
    clock.restart();
    clock.record(0.3);
    expect(clock.take()).toEqual({ mean: 0.3, worst: 0.3, runWorst: 0.3 });
  });
});

describe('statsLines', () => {
  const sample = { fps: 60, calls: 11, triangles: 52_040, textureMegabytes: 23.46 };

  it('puts the physics step time on its own line when the game is stepping physics', () => {
    const physics = { mean: 0.123, worst: 0.48, runWorst: 2.1 };
    expect(statsLines({ ...sample, physics }, 'high')).toEqual([
      '60 fps · 11 draws · 52.0k tris · high',
      'textures 23.5 MB',
      'physics 0.12 ms · max 0.48 · run max 2.10',
    ]);
  });

  it('leaves physics out when nothing was stepped', () => {
    expect(statsLines({ ...sample, physics: null }, 'low')).toEqual([
      '60 fps · 11 draws · 52.0k tris · low',
      'textures 23.5 MB',
    ]);
  });
});

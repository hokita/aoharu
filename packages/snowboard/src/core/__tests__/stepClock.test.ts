import { describe, expect, it } from 'vitest';

import { createStepClock, nextRunStart, runFloor, statsLines } from '../stepClock.ts';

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
  const sample = {
    fps: 60,
    calls: 11,
    triangles: 52_040,
    textureMegabytes: 23.46,
    run: null,
    hitches: null,
  };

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

describe('statsLines with a run', () => {
  const sample = {
    fps: 60,
    calls: 11,
    triangles: 52_040,
    textureMegabytes: 23.46,
    physics: null,
    hitches: null,
  };

  it('shows the lowest frame rate of the run under the frame line', () => {
    expect(statsLines({ ...sample, run: { minFps: 57 } }, 'medium')).toEqual([
      '60 fps · 11 draws · 52.0k tris · medium',
      'run min 57 fps',
      'textures 23.5 MB',
    ]);
  });

  it('shows a dash until the run has a counted sample', () => {
    expect(statsLines({ ...sample, run: { minFps: null } }, 'medium')[1]).toBe('run min – fps');
  });
});

describe('runFloor', () => {
  const at = (startedAt: number, fps: number) => ({ startedAt, fps });

  it('counts nothing before the run starts', () => {
    expect(runFloor(null, at(10, 20), null)).toBeNull();
  });

  it('ignores samples that begin in the first two seconds of the run', () => {
    expect(runFloor(null, at(101.9, 20), 100)).toBeNull();
    expect(runFloor(null, at(102, 58), 100)).toBe(58);
  });

  it('keeps the lowest counted sample', () => {
    const floor = [at(103, 60), at(103.5, 54), at(104, 59)].reduce<number | null>(
      (lowest, sample) => runFloor(lowest, sample, 100),
      null,
    );
    expect(floor).toBe(54);
  });
});

describe('nextRunStart', () => {
  it('has no run while the rider waits at the start', () => {
    expect(nextRunStart({ previous: 5, phase: 'ready', restarted: false, now: 9 })).toBeNull();
  });

  it('starts the run when the rider sets off and keeps that time afterwards', () => {
    expect(nextRunStart({ previous: null, phase: 'riding', restarted: false, now: 9 })).toBe(9);
    expect(nextRunStart({ previous: 9, phase: 'air', restarted: false, now: 12 })).toBe(9);
  });

  it('starts a new run on リセット even when the rider sets off again at once', () => {
    expect(nextRunStart({ previous: 9, phase: 'riding', restarted: true, now: 20 })).toBe(20);
  });
});

describe('statsLines with the hitch log', () => {
  it('ends the panel with the worst frames of the run', () => {
    const hitch = {
      start: 14_200,
      end: 14_251,
      at: 12.2,
      total: 51,
      physics: 4,
      script: 2,
      render: 6,
      wait: 39,
      notes: ['segment'],
    };
    const lines = statsLines(
      {
        fps: 60,
        calls: 11,
        triangles: 52_040,
        textureMegabytes: 23.46,
        physics: null,
        run: { minFps: 47 },
        hitches: { worst: [hitch], collections: 4, full: 1 },
      },
      'medium',
    );
    expect(lines.slice(-3)).toEqual([
      'gc 4 · full 1 (iOS unverified)',
      '#1 12.2 s · 51 ms · segment',
      '#1 phys 4.0 · js 2.0 · draw 6.0 · wait 39.0',
    ]);
  });
});

import { describe, expect, it } from 'vitest';

import {
  COLLECTED,
  type FrameCost,
  frameCost,
  type HitchLog,
  hitchLines,
  recordFrame,
} from '../hitchLog.ts';

const frame = {
  start: 14_200,
  next: 14_251,
  renderStart: 14_206,
  renderEnd: 14_212,
  physics: 4,
  notes: ['segment', 'landed'],
};

describe('frameCost', () => {
  it('splits a frame into physics, other script, drawing and the wait for the next frame', () => {
    expect(frameCost(frame, 2)).toEqual({
      at: 12.2,
      total: 51,
      physics: 4,
      script: 2,
      render: 6,
      wait: 39,
      notes: ['segment', 'landed'],
    });
  });

  it('leaves out frames before the run and in its first two seconds', () => {
    expect(frameCost(frame, null)).toBeNull();
    expect(frameCost(frame, 12.5)).toBeNull();
  });

  it('counts a frame that drew nothing as all script and wait', () => {
    const cost = frameCost({ ...frame, renderStart: null, renderEnd: null }, 2);
    expect(cost).toMatchObject({ render: 0, script: 0, wait: 47 });
  });
});

describe('recordFrame', () => {
  const cost = (at: number, total: number, notes: string[] = []): FrameCost => ({
    at,
    total,
    physics: 0,
    script: 0,
    render: 0,
    wait: total,
    notes,
  });
  const empty: HitchLog = { worst: [], collections: 0 };

  it('keeps the three longest frames of the run, longest first', () => {
    const log = [20, 50, 17, 33, 40].reduce(
      (kept, total, i) => recordFrame(kept, cost(i, total)),
      empty,
    );
    expect(log.worst.map((f) => f.total)).toEqual([50, 40, 33]);
  });

  it('counts the frames in which a garbage collection finished', () => {
    const log = [[COLLECTED], [], [COLLECTED, 'segment']].reduce(
      (kept, notes, i) => recordFrame(kept, cost(i, 16, notes)),
      empty,
    );
    expect(log.collections).toBe(2);
  });

  it('builds nothing new for an ordinary frame', () => {
    const log = [20, 50, 33].reduce((kept, total, i) => recordFrame(kept, cost(i, total)), empty);
    expect(recordFrame(log, cost(9, 17))).toBe(log);
  });
});

describe('hitchLines', () => {
  it('names when each hitch happened, how long it took, where the time went and what happened then', () => {
    const cost = frameCost(frame, 2);
    expect(cost && hitchLines({ worst: [cost], collections: 0 })).toEqual([
      'gc 0',
      '#1 12.2 s · 51 ms · segment, landed',
      '#1 phys 4.0 · js 2.0 · draw 6.0 · wait 39.0',
    ]);
  });

  it('numbers the hitches, so two alike still read as two lines', () => {
    const cost = frameCost(frame, 2);
    const lines = cost ? hitchLines({ worst: [cost, cost], collections: 0 }) : [];
    expect(new Set(lines).size).toBe(5);
    expect(lines[3]).toBe('#2 12.2 s · 51 ms · segment, landed');
  });

  it('says so while the run has no counted frame yet', () => {
    expect(hitchLines({ worst: [], collections: 0 })).toEqual(['gc 0', 'hitches –']);
  });

  it('starts with how many garbage collections the run has seen', () => {
    expect(hitchLines({ worst: [], collections: 15 })[0]).toBe('gc 15');
  });
});

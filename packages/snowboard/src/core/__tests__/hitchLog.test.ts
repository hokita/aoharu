import { describe, expect, it } from 'vitest';

import {
  COLLECTED,
  type FrameCost,
  FULL_COLLECTED,
  frameCost,
  type HitchLog,
  hitchLines,
  noteCollection,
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
      start: 14_200,
      end: 14_251,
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
    start: at * 1000,
    end: at * 1000 + total,
    at,
    total,
    physics: 0,
    script: 0,
    render: 0,
    wait: total,
    notes,
  });
  const empty: HitchLog = { worst: [], collections: 0, full: 0 };

  it('keeps the three longest frames of the run, longest first', () => {
    const log = [20, 50, 17, 33, 40].reduce(
      (kept, total, i) => recordFrame(kept, cost(i, total)),
      empty,
    );
    expect(log.worst.map((f) => f.total)).toEqual([50, 40, 33]);
  });

  it('builds nothing new for an ordinary frame', () => {
    const log = [20, 50, 33].reduce((kept, total, i) => recordFrame(kept, cost(i, total)), empty);
    expect(recordFrame(log, cost(9, 17))).toBe(log);
  });
});

describe('noteCollection', () => {
  const settled = 2;
  const hitch = frameCost(frame, settled);
  const kept: HitchLog = { worst: hitch ? [hitch] : [], collections: 0, full: 0 };

  it('counts every collection once the run has settled, and the full ones apart', () => {
    const log = noteCollection(
      noteCollection(kept, 'any', 20_000, settled),
      'full',
      20_000,
      settled,
    );
    expect(log).toMatchObject({ collections: 1, full: 1 });
  });

  it('leaves out collections before the run has settled', () => {
    expect(noteCollection(kept, 'any', 3_000, settled)).toBe(kept);
  });

  it('tags a kept hitch when a collection finishes in it or reports in shortly after', () => {
    const late = noteCollection(kept, 'any', 14_251 + 60, settled);
    expect(late.worst[0]?.notes).toEqual(['segment', 'landed', COLLECTED]);
    const full = noteCollection(kept, 'full', 14_220, settled);
    expect(full.worst[0]?.notes).toContain(FULL_COLLECTED);
  });

  it('does not tag a hitch for a collection long after it', () => {
    expect(noteCollection(kept, 'any', 14_251 + 500, settled).worst[0]?.notes).toEqual([
      'segment',
      'landed',
    ]);
  });
});

describe('hitchLines', () => {
  it('names when each hitch happened, how long it took, where the time went and what happened then', () => {
    const cost = frameCost(frame, 2);
    expect(cost && hitchLines({ worst: [cost], collections: 0, full: 0 })).toEqual([
      'gc 0 · full 0 (iOS unverified)',
      '#1 12.2 s · 51 ms · segment, landed',
      '#1 phys 4.0 · js 2.0 · draw 6.0 · wait 39.0',
    ]);
  });

  it('numbers the hitches, so two alike still read as two lines', () => {
    const cost = frameCost(frame, 2);
    const lines = cost ? hitchLines({ worst: [cost, cost], collections: 0, full: 0 }) : [];
    expect(new Set(lines).size).toBe(5);
    expect(lines[3]).toBe('#2 12.2 s · 51 ms · segment, landed');
  });

  it('says so while the run has no counted frame yet', () => {
    expect(hitchLines({ worst: [], collections: 0, full: 0 })).toEqual([
      'gc 0 · full 0 (iOS unverified)',
      'hitches –',
    ]);
  });

  it('starts with how many garbage collections the run has seen, and how many were full', () => {
    expect(hitchLines({ worst: [], collections: 15, full: 2 })[0]).toBe(
      'gc 15 · full 2 (iOS unverified)',
    );
  });
});

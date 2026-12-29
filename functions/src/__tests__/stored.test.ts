import { describe, expect, it } from 'vitest';

import { parseBest, parseBoard, parseRun } from '../stored';

describe('parseBoard', () => {
  it('keeps legacy rows and rows with a uid', () => {
    const entries = [
      { name: 'a', score: 9, at: 1 },
      { uid: 'u1', name: 'b', score: 5, at: 2 },
    ];
    expect(parseBoard({ entries })).toEqual(entries);
  });

  it('drops malformed rows instead of trusting them', () => {
    const entries = [{ name: 'a', score: '9', at: 1 }, null, { name: 'b', score: 5, at: 2 }];
    expect(parseBoard({ entries })).toEqual([{ name: 'b', score: 5, at: 2 }]);
  });

  it('reads a missing or shapeless document as an empty board', () => {
    expect(parseBoard(undefined)).toEqual([]);
    expect(parseBoard({ entries: 'x' })).toEqual([]);
  });
});

describe('parseBest', () => {
  it('reads the stored best', () => {
    expect(parseBest({ uid: 'u1', name: 'a', best: 25, at: 1 })).toBe(25);
  });

  it('treats a missing or malformed best as no best yet', () => {
    expect(parseBest(undefined)).toBe(0);
    expect(parseBest({ best: '25' })).toBe(0);
  });
});

describe('parseRun', () => {
  it('reads a stored run', () => {
    expect(parseRun({ uid: 'u1', startedAt: 5, used: false, gameKey: 'bird' })).toEqual({
      uid: 'u1',
      startedAt: 5,
      used: false,
      gameKey: 'bird',
    });
  });

  it('refuses a run stored for snow, a game that is gone', () => {
    expect(parseRun({ uid: 'u1', startedAt: 5, used: false, gameKey: 'snow' })).toBeNull();
  });

  it('reads a run stored before runs carried a game as a bird run', () => {
    expect(parseRun({ uid: 'u1', startedAt: 5, used: false })).toEqual({
      uid: 'u1',
      startedAt: 5,
      used: false,
      gameKey: 'bird',
    });
  });

  it('reads a run with an unknown game as null', () => {
    expect(parseRun({ uid: 'u1', startedAt: 5, used: false, gameKey: 'chess' })).toBeNull();
  });

  it('reads a missing or malformed run as null', () => {
    expect(parseRun(undefined)).toBeNull();
    expect(parseRun({ uid: 'u1', startedAt: '5', used: false })).toBeNull();
    expect(parseRun({ uid: 'u1', startedAt: 5 })).toBeNull();
  });
});

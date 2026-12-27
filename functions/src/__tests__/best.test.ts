import { describe, expect, it } from 'vitest';

import { applyBest, type BoardEntry, periodKey } from '../core';

const row = (uid: string, score: number, at = 0): BoardEntry => ({ uid, name: uid, score, at });
const legacy = (name: string, score: number): BoardEntry => ({ name, score, at: 0 });

describe('applyBest', () => {
  it('keeps one row per uid with the higher score', () => {
    const first = applyBest([], row('u1', 10, 1));
    const second = applyBest(first.entries, row('u1', 20, 2));

    expect(second.entries).toEqual([row('u1', 20, 2)]);
    expect(second.qualified).toBe(true);
  });

  it('keeps the stored best and does not qualify a lower run from the same uid', () => {
    const first = applyBest([], row('u1', 20, 1));
    const second = applyBest(first.entries, row('u1', 10, 2));

    expect(second.entries).toEqual([row('u1', 20, 1)]);
    expect(second.qualified).toBe(false);
  });

  it('does not qualify a tie with the stored best', () => {
    const result = applyBest([row('u1', 20, 1)], row('u1', 20, 2));

    expect(result).toEqual({ entries: [row('u1', 20, 1)], qualified: false });
  });

  it('keeps legacy rows without a uid when merging', () => {
    const board = [50, 40, 30, 20, 10].map((score, i) => legacy(`p${i}`, score));
    const result = applyBest(board, row('u1', 35, 1));

    expect(result.entries.map((entry) => entry.score)).toEqual([50, 40, 35, 30, 20]);
    expect(result.entries.filter((entry) => entry.uid === undefined)).toHaveLength(4);
    expect(result.qualified).toBe(true);
  });

  it('pushes a legacy row out only by score', () => {
    const board = [50, 40, 30, 20, 10].map((score, i) => legacy(`p${i}`, score));

    expect(applyBest(board, row('u1', 5, 1))).toEqual({ entries: board, qualified: false });
  });

  it('moves a uid up instead of adding a second row', () => {
    const board = [row('u2', 50), row('u1', 30), row('u3', 20)];
    const result = applyBest(board, row('u1', 60, 9));

    expect(result.entries).toEqual([row('u1', 60, 9), row('u2', 50), row('u3', 20)]);
  });
});

describe('periodKey', () => {
  it('names the ISO week in Asia/Tokyo', () => {
    expect(periodKey(new Date('2026-12-27T15:30:00Z'))).toBe('2026-W53');
  });

  it('turns the week at Tokyo midnight, not UTC midnight', () => {
    expect(periodKey(new Date('2026-12-27T14:59:59Z'))).toBe('2026-W52');
    expect(periodKey(new Date('2026-12-27T15:00:00Z'))).toBe('2026-W53');
  });

  it('crosses the year on the Tokyo Monday of ISO week 1', () => {
    expect(periodKey(new Date('2027-01-03T14:59:59Z'))).toBe('2026-W53');
    expect(periodKey(new Date('2027-01-03T15:00:00Z'))).toBe('2027-W01');
  });

  it('pads single-digit weeks', () => {
    expect(periodKey(new Date('2027-03-01T03:00:00Z'))).toBe('2027-W09');
  });
});

import { describe, expect, it } from 'vitest';

import { applyScore, type Entry, isValidScore, sanitizeName } from '../core';

const e = (name: string, score: number, at = 0): Entry => ({ name, score, at });

describe('applyScore', () => {
  it('adds to an empty board and qualifies', () => {
    const r = applyScore([], e('とり', 3, 100));
    expect(r.qualified).toBe(true);
    expect(r.entries).toEqual([e('とり', 3, 100)]);
  });

  it('inserts in descending score order', () => {
    const board = [e('a', 10), e('b', 4)];
    const r = applyScore(board, e('c', 7, 1));
    expect(r.entries.map((x) => x.name)).toEqual(['a', 'c', 'b']);
    expect(r.qualified).toBe(true);
  });

  it('trims to five entries', () => {
    const board = [e('a', 50), e('b', 40), e('c', 30), e('d', 20), e('e', 10)];
    const r = applyScore(board, e('f', 25, 1));
    expect(r.entries).toHaveLength(5);
    expect(r.entries.map((x) => x.name)).toEqual(['a', 'b', 'c', 'f', 'd']);
    expect(r.qualified).toBe(true);
  });

  it('an existing entry wins a tie: matching 5th place does not qualify', () => {
    const board = [e('a', 50), e('b', 40), e('c', 30), e('d', 20), e('e', 10)];
    const r = applyScore(board, e('f', 10, 1));
    expect(r.qualified).toBe(false);
    expect(r.entries).toEqual(board);
  });

  it('a tie mid-board keeps the existing entry ahead of the newcomer', () => {
    const board = [e('a', 50), e('b', 30)];
    const r = applyScore(board, e('c', 30, 1));
    expect(r.entries.map((x) => x.name)).toEqual(['a', 'b', 'c']);
  });

  it('does not mutate the input array', () => {
    const board = [e('a', 50)];
    applyScore(board, e('b', 60, 1));
    expect(board).toEqual([e('a', 50)]);
  });
});

describe('isValidScore', () => {
  it.each([1, 500, 999])('accepts %d', (n) => {
    expect(isValidScore(n)).toBe(true);
  });
  it.each([0, -1, 1000, 1.5, NaN, Infinity, '5', null, undefined, {}])('rejects %p', (v) => {
    expect(isValidScore(v)).toBe(false);
  });
});

describe('sanitizeName', () => {
  it('trims surrounding whitespace', () => {
    expect(sanitizeName('  とり  ')).toBe('とり');
  });
  it('strips control and format characters', () => {
    expect(sanitizeName('と\u0000り\u200b')).toBe('とり');
  });
  it('accepts a 10-code-point Japanese name', () => {
    expect(sanitizeName('あいうえおかきくけこ')).toBe('あいうえおかきくけこ');
  });
  it('rejects an 11-code-point name', () => {
    expect(sanitizeName('あいうえおかきくけこさ')).toBeNull();
  });
  it('rejects empty and whitespace-only input', () => {
    expect(sanitizeName('')).toBeNull();
    expect(sanitizeName('   ')).toBeNull();
  });
  it('rejects non-strings', () => {
    expect(sanitizeName(42)).toBeNull();
    expect(sanitizeName(null)).toBeNull();
  });
});

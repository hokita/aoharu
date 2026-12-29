import { describe, expect, it } from 'vitest';

import { isValidScore, sanitizeName } from '../core';

describe('isValidScore', () => {
  it.each([1, 500, 999])('accepts %d', (n) => {
    expect(isValidScore(n, 999)).toBe(true);
  });
  it.each([0, -1, 1000, 1.5, NaN, Infinity, '5', null, undefined, {}])('rejects %p', (v) => {
    expect(isValidScore(v, 999)).toBe(false);
  });
  it('takes the cap of the game', () => {
    expect(isValidScore(99_999, 99_999)).toBe(true);
    expect(isValidScore(100_000, 99_999)).toBe(false);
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

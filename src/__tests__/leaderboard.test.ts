import { describe, expect, it } from 'vitest';

import { qualifies, sanitizeName, type Entry } from '../core/leaderboard';

const e = (name: string, score: number): Entry => ({ name, score, at: 0 });

describe('qualifies', () => {
  const fullBoard = [e('a', 50), e('b', 40), e('c', 30), e('d', 20), e('e', 10)];

  it('any positive score qualifies on a board with fewer than five entries', () => {
    expect(qualifies([], 1)).toBe(true);
    expect(qualifies([e('a', 99)], 1)).toBe(true);
  });

  it('beating fifth place qualifies', () => {
    expect(qualifies(fullBoard, 11)).toBe(true);
  });

  it('matching fifth place does not qualify (existing entry wins the tie)', () => {
    expect(qualifies(fullBoard, 10)).toBe(false);
  });

  it('below fifth place does not qualify', () => {
    expect(qualifies(fullBoard, 9)).toBe(false);
  });

  it('zero never qualifies', () => {
    expect(qualifies([], 0)).toBe(false);
  });
});

describe('sanitizeName', () => {
  it('trims and strips control characters', () => {
    expect(sanitizeName(' と\u0000り ')).toBe('とり');
  });
  it('accepts up to 10 code points and rejects 11', () => {
    expect(sanitizeName('あいうえおかきくけこ')).toBe('あいうえおかきくけこ');
    expect(sanitizeName('あいうえおかきくけこさ')).toBeNull();
  });
  it('rejects empty results', () => {
    expect(sanitizeName('   ')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import {
  glyphsOf,
  qualifies,
  sanitizeName,
  trimToCodePoints,
  type Entry,
} from '../core/leaderboard';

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

describe('trimToCodePoints', () => {
  it('leaves a short value alone', () => {
    expect(trimToCodePoints('とり', 10)).toBe('とり');
  });

  it('trims by code points, not UTF-16 units', () => {
    // Ten emoji are twenty UTF-16 units but only ten code points: all fit.
    const tenEmoji = '🐦'.repeat(10);
    expect(trimToCodePoints(tenEmoji, 10)).toBe(tenEmoji);
    expect([...trimToCodePoints('🐦'.repeat(12), 10)]).toHaveLength(10);
  });

  it('never splits a surrogate pair', () => {
    const trimmed = trimToCodePoints('🐦'.repeat(11), 10);
    expect(trimmed).toBe('🐦'.repeat(10));
    expect(trimmed.endsWith('\uD83D')).toBe(false);
  });

  it('trims plain Japanese text at the code-point limit', () => {
    expect(trimToCodePoints('あいうえおかきくけこさし', 10)).toBe('あいうえおかきくけこ');
  });
});

describe('glyphsOf', () => {
  it('collects the characters of every entry name', () => {
    const glyphs = glyphsOf([e('とり', 5), e('すずめ', 3)]);
    for (const ch of 'とりすずめ') expect(glyphs).toContain(ch);
  });

  it('includes the digits of the scores, so numerals load too', () => {
    expect(glyphsOf([e('a', 407)])).toContain('4');
    expect(glyphsOf([e('a', 407)])).toContain('7');
  });

  it('returns an empty string for an empty board', () => {
    expect(glyphsOf([])).toBe('');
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

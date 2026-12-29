import {
  clampFieldValue,
  type Entry,
  glyphsOf,
  highlightIndexOf,
  qualifies,
  sanitizeName,
  trimToCodePoints,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';

const e = (name: string, score: number): Entry => ({ name, score, at: 0 });
const BIRD_MAX = 999;

describe('qualifies', () => {
  it('takes the cap of the game', () => {
    expect(qualifies([], 1240, 'me', 99_999)).toBe(true);
    expect(qualifies([], 100_000, 'me', 99_999)).toBe(false);
  });

  const fullBoard = [e('a', 50), e('b', 40), e('c', 30), e('d', 20), e('e', 10)];

  it('any positive score qualifies on a board with fewer than five entries', () => {
    expect(qualifies([], 1, 'me', BIRD_MAX)).toBe(true);
    expect(qualifies([e('a', 99)], 1, 'me', BIRD_MAX)).toBe(true);
  });

  it('beating fifth place qualifies', () => {
    expect(qualifies(fullBoard, 11, 'me', BIRD_MAX)).toBe(true);
  });

  it('matching fifth place does not qualify (existing entry wins the tie)', () => {
    expect(qualifies(fullBoard, 10, 'me', BIRD_MAX)).toBe(false);
  });

  it('below fifth place does not qualify', () => {
    expect(qualifies(fullBoard, 9, 'me', BIRD_MAX)).toBe(false);
  });

  it('zero never qualifies', () => {
    expect(qualifies([], 0, 'me', BIRD_MAX)).toBe(false);
  });

  it('accepts a score at the server maximum', () => {
    expect(qualifies([], BIRD_MAX, 'me', BIRD_MAX)).toBe(true);
  });

  it('refuses a score the server would reject, rather than prompting in vain', () => {
    expect(qualifies([], BIRD_MAX + 1, 'me', BIRD_MAX)).toBe(false);
  });

  const mine = (score: number): Entry => ({ ...e('me', score), uid: 'me' });

  it('does not qualify a run that only matches or trails my own row', () => {
    const board = [mine(80), e('b', 70), e('c', 60), e('d', 50), e('e', 40)];
    expect(qualifies(board, 50, 'me', BIRD_MAX)).toBe(false);
    expect(qualifies(board, 80, 'me', BIRD_MAX)).toBe(false);
  });

  it('does not qualify a repeat run below my best on a board with fewer than five players', () => {
    expect(qualifies([mine(30), e('b', 20)], 12, 'me', BIRD_MAX)).toBe(false);
  });

  it('qualifies beating my own best, which replaces my row rather than taking another', () => {
    const board = [mine(80), e('b', 70), e('c', 60), e('d', 50), e('e', 40)];
    expect(qualifies(board, 81, 'me', BIRD_MAX)).toBe(true);
  });

  it('judges the cut without my own row once I beat my best', () => {
    const board = [e('a', 70), e('b', 60), e('c', 50), e('d', 40), mine(10)];
    expect(qualifies(board, 20, 'me', BIRD_MAX)).toBe(true);
  });

  it("treats another player's row with my name as someone else", () => {
    const board = [
      e('a', 70),
      e('b', 60),
      e('c', 50),
      e('d', 40),
      { ...e('me', 30), uid: 'other' },
    ];
    expect(qualifies(board, 30, 'me', BIRD_MAX)).toBe(false);
  });
});

describe('trimToCodePoints', () => {
  it('leaves a short value alone', () => {
    expect(trimToCodePoints('とり', 10)).toBe('とり');
  });

  it('trims by code points, not UTF-16 units', () => {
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

describe('clampFieldValue', () => {
  it('leaves an ordinary name alone', () => {
    expect(clampFieldValue('とり')).toBe('とり');
  });

  it('trims to ten code points', () => {
    expect(clampFieldValue('あいうえおかきくけこさし')).toBe('あいうえおかきくけこ');
  });

  it('counts what survives sanitizing, not the raw characters', () => {
    const raw = `${'\u200b'.repeat(10)}鳥`;
    expect(clampFieldValue(raw)).toBe('鳥');
    expect(sanitizeName(clampFieldValue(raw))).toBe('鳥');
  });

  it('drops leading whitespace the server would strip anyway', () => {
    expect(clampFieldValue('   とり')).toBe('とり');
  });

  it('keeps ten emoji, which are twenty UTF-16 units', () => {
    expect(clampFieldValue('🐦'.repeat(10))).toBe('🐦'.repeat(10));
  });
});

describe('highlightIndexOf', () => {
  it('returns -1 when nothing was submitted', () => {
    expect(highlightIndexOf([e('a', 5)], undefined)).toBe(-1);
  });

  it('finds the row that was just submitted', () => {
    const board = [e('a', 9), e('とり', 5), e('c', 1)];
    expect(highlightIndexOf(board, { name: 'とり', score: 5 })).toBe(1);
  });

  it('picks the newcomer, not the older entry it tied with', () => {
    const board = [e('a', 9), e('とり', 5), e('とり', 5), e('c', 1)];
    expect(highlightIndexOf(board, { name: 'とり', score: 5 })).toBe(2);
  });

  it('returns -1 when the submission is not on the board', () => {
    const board = [e('a', 9)];
    expect(highlightIndexOf(board, { name: 'とり', score: 5 })).toBe(-1);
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

describe('clampFieldValue with an explicit max', () => {
  it('clamps to the max it is given, not to MAX_NAME_LENGTH', () => {
    expect(clampFieldValue('あ'.repeat(30), 20)).toBe('あ'.repeat(20));
  });

  it('still clamps to MAX_NAME_LENGTH when given no max', () => {
    expect(clampFieldValue('あ'.repeat(30))).toBe('あ'.repeat(10));
  });
});

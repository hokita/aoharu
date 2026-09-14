import { describe, expect, it } from 'vitest';

import { STAGE_NAMES, TIERS } from '../core/life/board';
import {
  MAX_TEXT_LENGTH,
  parsePending,
  STAGE_CHOICES,
  type Suggestion,
  sameSuggestion,
  sanitizeSuggestion,
  TIER_CHOICES,
} from '../core/suggestion';

const valid: Suggestion = {
  text: '文化祭で大かっさい',
  stage: '高校1年',
  tier: 'great',
  name: 'ひで',
};

describe('STAGE_CHOICES / TIER_CHOICES', () => {
  // Derived, not written out: a sixth stage added to board.ts must show up on
  // the form rather than quietly going unasked-about.
  it('offers exactly the board stages, in board order', () => {
    expect([...STAGE_CHOICES]).toEqual([...STAGE_NAMES]);
  });

  it('offers exactly the board tiers, in board order', () => {
    expect(TIER_CHOICES.map((choice) => choice.value)).toEqual([...TIERS]);
  });

  it('labels every tier in words a child can answer', () => {
    expect(TIER_CHOICES.map((choice) => choice.label)).toEqual([
      'すごくいいこと',
      'いいこと',
      'わるいこと',
      'すごくわるいこと',
    ]);
  });
});

describe('sanitizeSuggestion', () => {
  it('accepts a filled-in form', () => {
    expect(sanitizeSuggestion(valid)).toEqual(valid);
  });

  it('rejects empty and whitespace-only text', () => {
    expect(sanitizeSuggestion({ ...valid, text: '' })).toBeNull();
    expect(sanitizeSuggestion({ ...valid, text: '   ' })).toBeNull();
  });

  it('trims the text it keeps', () => {
    expect(sanitizeSuggestion({ ...valid, text: '  おこづかい  ' })?.text).toBe('おこづかい');
  });

  it('rejects text longer than the cap', () => {
    expect(sanitizeSuggestion({ ...valid, text: 'あ'.repeat(MAX_TEXT_LENGTH + 1) })).toBeNull();
  });

  it('counts a surrogate pair as one character', () => {
    const text = '🎉'.repeat(MAX_TEXT_LENGTH);
    expect(sanitizeSuggestion({ ...valid, text })?.text).toBe(text);
  });

  it('rejects a stage the board does not have', () => {
    expect(sanitizeSuggestion({ ...valid, stage: '幼稚園' })).toBeNull();
  });

  it('rejects a tier the board does not have', () => {
    expect(sanitizeSuggestion({ ...valid, tier: 'amazing' })).toBeNull();
  });

  // The page is the only caller today, but a hand-edited DOM is a caller too.
  it('rejects garbage in place of strings', () => {
    expect(sanitizeSuggestion({ ...valid, text: 42 })).toBeNull();
    expect(sanitizeSuggestion({ ...valid, stage: null })).toBeNull();
    expect(sanitizeSuggestion({ ...valid, tier: undefined })).toBeNull();
  });

  it('normalises an absent, empty or unusable name to the empty string', () => {
    expect(sanitizeSuggestion({ ...valid, name: undefined })?.name).toBe('');
    expect(sanitizeSuggestion({ ...valid, name: '  ' })?.name).toBe('');
    expect(sanitizeSuggestion({ ...valid, name: 'あ'.repeat(11) })?.name).toBe('');
  });

  it('keeps a usable name, trimmed', () => {
    expect(sanitizeSuggestion({ ...valid, name: ' ひで ' })?.name).toBe('ひで');
  });
});

describe('sameSuggestion', () => {
  it('is true for two suggestions equal in all four fields', () => {
    expect(sameSuggestion(valid, { ...valid })).toBe(true);
  });

  it('is false when the text differs', () => {
    expect(sameSuggestion(valid, { ...valid, text: '文化祭で大失敗' })).toBe(false);
  });

  it('is false when the stage differs', () => {
    expect(sameSuggestion(valid, { ...valid, stage: '高校2年' })).toBe(false);
  });

  it('is false when the tier differs', () => {
    expect(sameSuggestion(valid, { ...valid, tier: 'bad' })).toBe(false);
  });

  it('is false when the name differs', () => {
    expect(sameSuggestion(valid, { ...valid, name: 'たろう' })).toBe(false);
  });
});

describe('parsePending', () => {
  const pending = { id: 'abc123', suggestion: valid };

  it('round-trips through JSON.stringify', () => {
    expect(parsePending(JSON.stringify(pending))).toEqual(pending);
  });

  it('rejects null', () => {
    expect(parsePending(null)).toBeNull();
  });

  it('rejects the empty string', () => {
    expect(parsePending('')).toBeNull();
  });

  it('rejects malformed JSON', () => {
    expect(parsePending('{')).toBeNull();
  });

  it('rejects a non-string id', () => {
    expect(parsePending(JSON.stringify({ ...pending, id: 42 }))).toBeNull();
  });

  it('rejects a missing id', () => {
    const { suggestion } = pending;
    expect(parsePending(JSON.stringify({ suggestion }))).toBeNull();
  });

  it('rejects a suggestion with an unknown stage', () => {
    expect(
      parsePending(JSON.stringify({ ...pending, suggestion: { ...valid, stage: '幼稚園' } })),
    ).toBeNull();
  });
});

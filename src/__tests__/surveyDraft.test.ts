import { describe, expect, it } from 'vitest';

import { MAX_TEXT_LENGTH } from '../core/suggestion';
import { type Draft, draftError, EMPTY_DRAFT } from '../survey/draft';

const filled: Draft = { text: 'おこづかい', stage: '高校1年', tier: 'good', name: '' };

describe('draftError', () => {
  it('passes a filled-in draft', () => {
    expect(draftError(filled)).toBeNull();
  });

  it('names the missing field rather than failing silently', () => {
    expect(draftError({ ...filled, text: '  ' })).toBe('イベントをかいてね');
    expect(draftError({ ...filled, stage: null })).toBe('いつのことかをえらんでね');
    expect(draftError({ ...filled, tier: null })).toBe('いいことか、わるいことかをえらんでね');
  });

  // Text first: a player who has typed nothing should be told that, not sent
  // hunting for a button they have not reached yet.
  it('reports the topmost unfinished field when several are empty', () => {
    expect(draftError(EMPTY_DRAFT)).toBe('イベントをかいてね');
  });

  it('starts empty', () => {
    expect(EMPTY_DRAFT).toEqual({ text: '', stage: null, tier: null, name: '' });
  });

  it('accepts text right up to the cap', () => {
    expect(draftError({ ...filled, text: 'あ'.repeat(MAX_TEXT_LENGTH) })).toBeNull();
  });
});

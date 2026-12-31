import { describe, expect, it } from 'vitest';
import { isAudible } from '../sfx.ts';

describe('isAudible', () => {
  it('plays only while the audio clock runs, so nothing piles up while muted or hidden', () => {
    expect(isAudible('running')).toBe(true);
    expect(isAudible('suspended')).toBe(false);
    expect(isAudible('closed')).toBe(false);
  });
});

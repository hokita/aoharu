import { CODE_ALPHABET, FRIEND_CODE_LENGTH, friendCodeInput } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';

describe('friendCodeInput', () => {
  it('upper-cases what is typed and keeps only letters the codes use', () => {
    expect(friendCodeInput('k7q-m 2xpa')).toBe('K7QM2XPA');
  });

  it('drops the look-alikes the alphabet leaves out', () => {
    expect(friendCodeInput('O0I1abc')).toBe('ABC');
  });

  it('stops at the code length', () => {
    expect(friendCodeInput('ABCDEFGHJK')).toHaveLength(FRIEND_CODE_LENGTH);
  });

  it('uses the alphabet without 0, O, 1 or I', () => {
    expect(CODE_ALPHABET).not.toMatch(/[0O1I]/);
    expect(FRIEND_CODE_LENGTH).toBe(8);
  });
});

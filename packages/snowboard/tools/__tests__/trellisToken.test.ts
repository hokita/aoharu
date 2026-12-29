import { describe, expect, it } from 'vitest';

import { classifySpaceError, redactToken, requireToken } from '../trellis/token.ts';

describe('requireToken', () => {
  it('asks for setup when HF_TOKEN is missing or blank', () => {
    expect(() => requireToken({})).toThrow('HF_TOKEN setup needed');
    expect(() => requireToken({ HF_TOKEN: '  ' })).toThrow('HF_TOKEN setup needed');
  });

  it('returns the token from the environment', () => {
    expect(requireToken({ HF_TOKEN: 'hf_abc' })).toBe('hf_abc');
  });
});

describe('redactToken', () => {
  it('removes every occurrence of the token', () => {
    expect(redactToken('auth hf_abc failed for hf_abc', 'hf_abc')).toBe(
      'auth [HF_TOKEN] failed for [HF_TOKEN]',
    );
  });
});

describe('classifySpaceError', () => {
  it.each([
    ['You have exceeded your ZeroGPU runs limit', 'quota'],
    [
      'You have exceeded your GPU quota (60s left vs. 240s requested). Try again in 13:20:01',
      'quota',
    ],
    ['ZeroGPU quota exceeded', 'quota'],
    ['Upgrade to PRO to get more usage', 'payment'],
    ['Insufficient credit balance, add a payment method', 'payment'],
    ['CUDA out of memory', 'other'],
  ] as const)('%s is %s', (message, kind) => {
    expect(classifySpaceError(message)).toBe(kind);
  });
});

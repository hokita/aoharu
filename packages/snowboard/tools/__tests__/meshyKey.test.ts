import { describe, expect, it } from 'vitest';

import { redactKey, requireKey } from '../meshy/key.ts';

describe('requireKey', () => {
  it('asks for setup when MESHY_API_KEY is missing or blank', () => {
    expect(() => requireKey({})).toThrow('MESHY_API_KEY setup needed');
    expect(() => requireKey({ MESHY_API_KEY: ' ' })).toThrow('MESHY_API_KEY setup needed');
  });

  it('returns the key from the environment', () => {
    expect(requireKey({ MESHY_API_KEY: 'msy_abc' })).toBe('msy_abc');
  });
});

describe('redactKey', () => {
  it('removes every occurrence of the key', () => {
    expect(redactKey('Bearer msy_abc rejected msy_abc', 'msy_abc')).toBe(
      'Bearer [MESHY_API_KEY] rejected [MESHY_API_KEY]',
    );
  });
});

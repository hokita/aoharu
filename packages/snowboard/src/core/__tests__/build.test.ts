import { describe, expect, it } from 'vitest';

import { buildLabel } from '../build.ts';

describe('buildLabel', () => {
  it('reads as the short hash then the build day', () => {
    expect(buildLabel({ sha: 'c2b1d01', date: '2026-12-31' })).toBe('c2b1d01 2026-12-31');
  });
});

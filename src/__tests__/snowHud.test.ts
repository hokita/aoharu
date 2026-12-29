import { describe, expect, it } from 'vitest';

import { formatMetres } from '../core/snow/metres';

describe('formatMetres', () => {
  it('groups thousands and adds the unit', () => {
    expect(formatMetres(1240)).toBe('1,240 m');
    expect(formatMetres(0)).toBe('0 m');
    expect(formatMetres(99_999)).toBe('99,999 m');
  });
});

import { describe, expect, it } from 'vitest';

import { createScore, increment } from '../core/score';

describe('score', () => {
  it('starts at zero', () => {
    expect(createScore()).toEqual({ value: 0 });
  });

  it('increments by n without mutating', () => {
    const s = createScore();
    expect(increment(s, 2)).toEqual({ value: 2 });
    expect(s).toEqual({ value: 0 });
  });
});

import { describe, expect, it } from 'vitest';

import { quitStep } from '../quit.ts';

describe('quitStep', () => {
  it('leaves straight away when there is no score to lose', () => {
    expect(quitStep(0, false)).toBe('leave');
  });

  it('asks first when leaving would throw away a score', () => {
    expect(quitStep(120, false)).toBe('confirm');
  });

  it('leaves once the player has confirmed', () => {
    expect(quitStep(120, true)).toBe('leave');
  });
});

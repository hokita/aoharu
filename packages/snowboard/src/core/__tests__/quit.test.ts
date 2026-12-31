import { describe, expect, it } from 'vitest';

import { quitStep } from '../quit.ts';

const ORIGIN = 'https://aoharu.example';
const PLAIN = { referrer: `${ORIGIN}/`, origin: ORIGIN };

describe('quitStep', () => {
  it('leaves straight away when there is no score to lose', () => {
    expect(quitStep(0, false, PLAIN)).toEqual({ leaveTo: '/' });
  });

  it('asks first when leaving would throw away a score', () => {
    expect(quitStep(120, false, PLAIN)).toBe('confirm');
  });

  it('leaves once the player has confirmed', () => {
    expect(quitStep(120, true, PLAIN)).toEqual({ leaveTo: '/' });
  });

  it('returns to the debug menu the game was opened from', () => {
    const page = { referrer: `${ORIGIN}/?debug=true`, origin: ORIGIN };
    expect(quitStep(0, false, page)).toEqual({ leaveTo: '/?debug=true' });
  });

  it('returns to the home menu when opened from another site', () => {
    const page = { referrer: 'https://elsewhere.example/?debug=true', origin: ORIGIN };
    expect(quitStep(0, false, page)).toEqual({ leaveTo: '/' });
  });
});

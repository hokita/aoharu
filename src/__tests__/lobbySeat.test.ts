import { describe, expect, it } from 'vitest';
import { seatTappable } from '../ui/life/lobbySeat';

const ready = { identified: true, offline: false, stale: false, holder: null, mine: false };

describe('seatTappable', () => {
  it('keeps an empty seat closed until sign-in gives the player a uid', () => {
    expect(seatTappable({ ...ready, identified: false })).toBe(false);
  });

  it('opens an empty seat once signed in', () => {
    expect(seatTappable(ready)).toBe(true);
  });

  it('lets the player release their own seat', () => {
    expect(seatTappable({ ...ready, holder: 'uid-a', mine: true })).toBe(true);
  });

  it('closes a seat someone else holds', () => {
    expect(seatTappable({ ...ready, holder: 'uid-b' })).toBe(false);
  });

  it('closes every seat while offline or while a finished game is still in the room', () => {
    expect(seatTappable({ ...ready, offline: true })).toBe(false);
    expect(seatTappable({ ...ready, stale: true })).toBe(false);
  });
});

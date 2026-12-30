import { describe, expect, it } from 'vitest';

import { keyReachesRide, menuKey } from '../menuKeys.ts';

describe('menuKey', () => {
  it('pauses on Escape or P', () => {
    expect(menuKey('Escape')).toBe('pause');
    expect(menuKey('KeyP')).toBe('pause');
  });

  it('restarts on R', () => {
    expect(menuKey('KeyR')).toBe('restart');
  });

  it('leaves riding keys alone', () => {
    expect(menuKey('Space')).toBeNull();
    expect(menuKey('ArrowLeft')).toBeNull();
  });
});

describe('keyReachesRide', () => {
  it('lets keys on the page reach the rider', () => {
    expect(keyReachesRide('BODY')).toBe(true);
    expect(keyReachesRide('CANVAS')).toBe(true);
    expect(keyReachesRide(null)).toBe(true);
  });

  it('keeps keys that press a focused button away from the rider', () => {
    expect(keyReachesRide('BUTTON')).toBe(false);
    expect(keyReachesRide('A')).toBe(false);
    expect(keyReachesRide('INPUT')).toBe(false);
  });
});

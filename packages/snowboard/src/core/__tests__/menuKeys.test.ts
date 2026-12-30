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

  it('mutes the music on M', () => {
    expect(menuKey('KeyM')).toBe('mute');
  });

  it('leaves riding keys alone', () => {
    expect(menuKey('Space')).toBeNull();
    expect(menuKey('ArrowLeft')).toBeNull();
  });
});

describe('keyReachesRide', () => {
  const button = { tag: 'BUTTON', tabIndex: 0 };

  it('lets keys on the page reach the rider', () => {
    expect(keyReachesRide('Space', { tag: 'BODY', tabIndex: -1 })).toBe(true);
    expect(keyReachesRide('Enter', null)).toBe(true);
  });

  it('keeps keys that press a focused button away from the rider', () => {
    expect(keyReachesRide('Space', button)).toBe(false);
    expect(keyReachesRide('Enter', button)).toBe(false);
    expect(keyReachesRide('Enter', { tag: 'A', tabIndex: 0 })).toBe(false);
  });

  it('still steers and brakes while a button has focus', () => {
    expect(keyReachesRide('ArrowLeft', button)).toBe(true);
    expect(keyReachesRide('KeyD', button)).toBe(true);
    expect(keyReachesRide('ArrowDown', button)).toBe(true);
  });

  it('lets a tapped touch button pass the jump key through', () => {
    expect(keyReachesRide('Space', { tag: 'BUTTON', tabIndex: -1 })).toBe(true);
  });
});

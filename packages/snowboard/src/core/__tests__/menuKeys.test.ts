import { describe, expect, it } from 'vitest';

import { menuKey } from '../menuKeys.ts';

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

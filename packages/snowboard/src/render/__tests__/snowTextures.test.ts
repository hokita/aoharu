import { describe, expect, it } from 'vitest';

import { corduroyAlbedo } from '../snowTextures.ts';

describe('corduroyAlbedo', () => {
  it('writes the groove and crest colours as sRGB bytes', () => {
    expect(corduroyAlbedo(0)).toEqual([0xa8, 0xa6, 0xda]);
    expect(corduroyAlbedo(0.5)).toEqual([0xef, 0xf2, 0xfa]);
  });
});

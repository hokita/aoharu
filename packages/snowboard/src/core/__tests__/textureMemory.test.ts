import { describe, expect, it } from 'vitest';

import { textureMegabytes } from '../textureMemory.ts';

const MB = 1024 * 1024;

describe('textureMegabytes', () => {
  it('counts four bytes a texel and a third more for a mip chain', () => {
    const plain = { width: 1024, height: 1024, bytesPerTexel: 4, mipmaps: false };
    expect(textureMegabytes([plain])).toBeCloseTo(4);
    expect(textureMegabytes([{ ...plain, mipmaps: true }])).toBeCloseTo(16 / 3);
  });

  it('adds every texture', () => {
    const shadow = { width: 2048, height: 2048, bytesPerTexel: 8, mipmaps: false };
    const puff = { width: 64, height: 64, bytesPerTexel: 4, mipmaps: true };
    expect(textureMegabytes([shadow, puff]) * MB).toBeCloseTo(2048 * 2048 * 8 + (64 * 64 * 16) / 3);
  });
});

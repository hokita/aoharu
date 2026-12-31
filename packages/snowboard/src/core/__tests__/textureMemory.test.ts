import { describe, expect, it } from 'vitest';

import { TIERS } from '../quality.ts';
import { cappedSize, firstLevelWithin, textureMegabytes } from '../textureMemory.ts';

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

describe('cappedSize', () => {
  it('halves a texture until its longer side fits the cap', () => {
    expect(cappedSize({ width: 2048, height: 2048 }, 1024)).toEqual({ width: 1024, height: 1024 });
    expect(cappedSize({ width: 4096, height: 1024 }, 1024)).toEqual({ width: 1024, height: 256 });
  });

  it('leaves a texture that already fits alone', () => {
    expect(cappedSize({ width: 1024, height: 512 }, 1024)).toBeNull();
    expect(cappedSize({ width: 2048, height: 2048 }, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('firstLevelWithin', () => {
  const chain = [2048, 1024, 512, 256].map((side) => ({ width: side, height: side }));

  it('skips the mip levels whose longer side is over the cap', () => {
    expect(firstLevelWithin(chain, 1024)).toBe(1);
    expect(firstLevelWithin(chain, 300)).toBe(3);
  });

  it('keeps the full chain when it fits, and the smallest level when nothing fits', () => {
    expect(firstLevelWithin(chain, Number.POSITIVE_INFINITY)).toBe(0);
    expect(firstLevelWithin(chain, 64)).toBe(3);
  });
});

describe('texture cap by tier', () => {
  it('caps textures at 1024 on low and keeps full size on medium and high', () => {
    expect(TIERS.low.textureCap).toBe(1024);
    expect(TIERS.medium.textureCap).toBe(Number.POSITIVE_INFINITY);
    expect(TIERS.high.textureCap).toBe(Number.POSITIVE_INFINITY);
  });
});

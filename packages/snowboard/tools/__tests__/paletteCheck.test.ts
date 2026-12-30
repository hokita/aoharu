import { describe, expect, it } from 'vitest';

import {
  type DecodedImage,
  type Palette,
  type PaletteSamples,
  paletteProblems,
  parsePalette,
  parseSamples,
  regionMedians,
} from '../paletteCheck.ts';

const palette: Palette = { tolerance: 6, regions: { jacket: '#7195AC', boots: '#E7E3DA' } };

function image(
  width: number,
  height: number,
  fill: (x: number, y: number) => number[],
): DecodedImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) data.set([...fill(x, y), 255], (y * width + x) * 4);
  return { width, height, data };
}

const twoRegions = (jacket: number[]) =>
  image(4, 2, (_x, y) => (y === 0 ? jacket : [0xe7, 0xe3, 0xda]));

const samples: PaletteSamples = {
  width: 4,
  height: 2,
  regions: {
    jacket: [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    boots: [
      [0, 1],
      [3, 1],
    ],
  },
};

describe('palette check', () => {
  it('reads each region median from the sampled texels, rows counted from the top', () => {
    const medians = regionMedians(twoRegions([0x71, 0x95, 0xac]), samples);
    expect(medians.jacket).toEqual([0x71, 0x95, 0xac]);
    expect(medians.boots).toEqual([0xe7, 0xe3, 0xda]);
  });

  it('passes colours within the tolerance', () => {
    expect(paletteProblems(palette, samples, twoRegions([0x71 + 6, 0x95, 0xac - 6]))).toEqual([]);
  });

  it('fails a region that drifts beyond the tolerance and names the colours', () => {
    expect(paletteProblems(palette, samples, twoRegions([0x66, 0x8c, 0xa3]))).toEqual([
      'jacket base colour #668CA3 drifts 11 from #7195AC (tolerance 6)',
    ]);
  });

  it('fails a palette region the build left without samples', () => {
    const missing = { ...samples, regions: { jacket: samples.regions.jacket ?? [] } };
    expect(paletteProblems(palette, missing, twoRegions([0x71, 0x95, 0xac]))).toEqual([
      'boots has no texture samples; run pnpm meshy:build',
    ]);
  });

  it('fails when the texture size differs from the one the samples were taken on', () => {
    expect(
      paletteProblems(palette, { ...samples, width: 8 }, twoRegions([0x71, 0x95, 0xac])),
    ).toEqual([
      'base colour texture is 4x2 but the samples were taken on 8x2; run pnpm meshy:build',
    ]);
  });

  it('parses the palette and the samples files and refuses malformed ones', () => {
    expect(parsePalette(JSON.stringify(palette))).toEqual(palette);
    expect(parseSamples(JSON.stringify(samples))).toEqual(samples);
    expect(() => parsePalette('{"regions":{"jacket":"blue"}}')).toThrow('palette');
    expect(() => parseSamples('{"width":4,"height":2,"regions":{"jacket":[[0]]}}')).toThrow(
      'samples',
    );
  });
});

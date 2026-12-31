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

function image(width: number, height: number, rgb: number[]): DecodedImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([...rgb, 255], i * 4);
  return { width, height, data };
}

const samples: PaletteSamples = {
  regions: {
    jacket: {
      material: 'jacket',
      width: 4,
      height: 2,
      points: [
        [0, 0],
        [1, 0],
        [2, 1],
      ],
    },
    boots: {
      material: 'boots',
      width: 2,
      height: 2,
      points: [
        [0, 1],
        [1, 1],
      ],
    },
  },
};

const garments = (jacket: number[]) => ({
  jacket: image(4, 2, jacket),
  boots: image(2, 2, [0xe7, 0xe3, 0xda]),
});

describe('palette check', () => {
  it('reads each region median from its own garment texture', () => {
    const medians = regionMedians(garments([0x71, 0x95, 0xac]), samples);
    expect(medians.jacket).toEqual([0x71, 0x95, 0xac]);
    expect(medians.boots).toEqual([0xe7, 0xe3, 0xda]);
  });

  it('passes colours within the tolerance', () => {
    expect(paletteProblems(palette, samples, garments([0x71 + 6, 0x95, 0xac - 6]))).toEqual([]);
  });

  it('fails a region that drifts beyond the tolerance and names the colours', () => {
    expect(paletteProblems(palette, samples, garments([0x66, 0x8c, 0xa3]))).toEqual([
      'jacket base colour #668CA3 drifts 11 from #7195AC (tolerance 6)',
    ]);
  });

  it('fails a palette region left without samples', () => {
    const missing = { regions: { jacket: samples.regions.jacket } };
    expect(
      paletteProblems(palette, missing as PaletteSamples, garments([0x71, 0x95, 0xac])),
    ).toEqual(['boots has no texture samples; run pnpm meshy:garments']);
  });

  it('fails when a garment texture is not the size the samples were taken on', () => {
    const images = { ...garments([0x71, 0x95, 0xac]), boots: image(4, 4, [0xe7, 0xe3, 0xda]) };
    expect(paletteProblems(palette, samples, images)).toEqual([
      'boots samples were taken on a 2x2 boots texture but it is 4x4; run pnpm meshy:garments',
    ]);
  });

  it('fails when the rider has no texture for a sampled garment', () => {
    const images = { jacket: image(4, 2, [0x71, 0x95, 0xac]) };
    expect(paletteProblems(palette, samples, images)).toEqual([
      'boots samples need a boots base colour texture',
    ]);
  });

  it('parses the palette and the samples files and refuses malformed ones', () => {
    expect(parsePalette(JSON.stringify(palette))).toEqual(palette);
    expect(parseSamples(JSON.stringify(samples))).toEqual(samples);
    expect(() => parsePalette('{"regions":{"jacket":"blue"}}')).toThrow('palette');
    expect(() =>
      parseSamples(
        '{"regions":{"jacket":{"material":"jacket","width":4,"height":2,"points":[[0]]}}}',
      ),
    ).toThrow('samples');
    expect(() => parseSamples('{"width":4,"height":2,"regions":{"jacket":[[0,0]]}}')).toThrow(
      'samples',
    );
  });
});

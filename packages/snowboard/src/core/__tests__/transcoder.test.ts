import { describe, expect, it } from 'vitest';

import { TRANSCODER_FILES, transcoderPath } from '../transcoder.ts';

describe('transcoderPath', () => {
  it('keeps the basis transcoder under the base URL, in a folder named for the three release', () => {
    expect(transcoderPath('/snowboard/', '188')).toBe('/snowboard/basis/188/');
  });
});

describe('TRANSCODER_FILES', () => {
  it('names the two files the KTX2 loader fetches from that folder', () => {
    expect(TRANSCODER_FILES).toEqual(['basis_transcoder.js', 'basis_transcoder.wasm']);
  });
});

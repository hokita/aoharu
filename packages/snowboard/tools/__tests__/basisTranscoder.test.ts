import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { REVISION } from 'three';
import { describe, expect, it } from 'vitest';

import { transcoderAssets } from '../basisTranscoder.ts';

const require = createRequire(import.meta.url);

describe('transcoderAssets', () => {
  it("copies three's basis transcoder into the folder named for its release", () => {
    const assets = transcoderAssets();
    expect(assets.map((asset) => asset.fileName)).toEqual([
      `basis/${REVISION}/basis_transcoder.js`,
      `basis/${REVISION}/basis_transcoder.wasm`,
    ]);
    const wasm = readFileSync(
      require.resolve('three/examples/jsm/libs/basis/basis_transcoder.wasm'),
    );
    expect(Buffer.compare(Buffer.from(assets[1]?.source ?? []), wasm)).toBe(0);
  });
});

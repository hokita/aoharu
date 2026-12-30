import { describe, expect, it } from 'vitest';

import { encodeWav } from '../wav.ts';

describe('encodeWav', () => {
  const left = Float32Array.from([0, 1, -1, 2]);
  const right = Float32Array.from([0.5, -0.5, 0, -2]);
  const wav = encodeWav({ left, right }, 44100);
  const view = new DataView(wav.buffer);

  it('writes a 16-bit stereo PCM header', () => {
    expect(new TextDecoder().decode(wav.subarray(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(wav.subarray(8, 12))).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(4 * 2 * 2);
    expect(wav.length).toBe(44 + 16);
  });

  it('interleaves the channels and clamps out-of-range samples', () => {
    const samples = Array.from({ length: 8 }, (_, index) => view.getInt16(44 + index * 2, true));
    expect(samples).toEqual([0, 16384, 32767, -16383, -32767, 0, 32767, -32767]);
  });
});

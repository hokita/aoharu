import type { Stereo } from '../src/audio/dsp/buffer.ts';

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const CHANNELS = 2;
const PCM_MAX = 32767;

export function encodeWav({ left, right }: Stereo, sampleRate: number): Uint8Array {
  const dataBytes = left.length * CHANNELS * BYTES_PER_SAMPLE;
  const bytes = new Uint8Array(HEADER_BYTES + dataBytes);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => bytes.set(new TextEncoder().encode(value), at);
  text(0, 'RIFF');
  view.setUint32(4, HEADER_BYTES - 8 + dataBytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, CHANNELS, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * CHANNELS * BYTES_PER_SAMPLE, true);
  view.setUint16(32, CHANNELS * BYTES_PER_SAMPLE, true);
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  text(36, 'data');
  view.setUint32(40, dataBytes, true);
  const pcm = (sample: number) => Math.round(Math.max(-1, Math.min(1, sample)) * PCM_MAX);
  for (let i = 0; i < left.length; i += 1) {
    view.setInt16(HEADER_BYTES + i * 4, pcm(left[i]), true);
    view.setInt16(HEADER_BYTES + i * 4 + 2, pcm(right[i]), true);
  }
  return bytes;
}

import { type Phrase, stemKey, stemsOf } from './arrangement.ts';
import { addStereo, type Stereo, stereo } from './dsp/buffer.ts';

export function mixPhrase(phrase: Phrase, stems: ReadonlyMap<string, Stereo>): Stereo {
  const parts = stemsOf(phrase).flatMap((stem) => stems.get(stemKey(stem)) ?? []);
  const out = stereo(parts[0]?.left.length ?? 0);
  for (const part of parts) addStereo(out, part, 1);
  return out;
}

export function peakOf({ left, right }: Stereo): number {
  let peak = 0;
  for (let i = 0; i < left.length; i += 1) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  return peak;
}

export function rmsOf({ left, right }: Stereo): number {
  let sum = 0;
  for (let i = 0; i < left.length; i += 1) sum += left[i] * left[i] + right[i] * right[i];
  return Math.sqrt(sum / (left.length * 2));
}

export function decibels(amplitude: number): number {
  return 20 * Math.log10(amplitude);
}

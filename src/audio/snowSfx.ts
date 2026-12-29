import type { SnowFlow } from '../core/snow/flow';
import { CARVE_SPEED } from '../core/snow/tuning';
import type { ToneSpec } from './sfx';

export const HISS_MAX_GAIN = 0.06;

export const START: ToneSpec[] = [
  { time: 0, duration: 0.1, freqStart: 440, freqEnd: 660, wave: 'triangle', gain: 0.18 },
  { time: 0.1, duration: 0.18, freqStart: 660, freqEnd: 990, wave: 'triangle', gain: 0.16 },
];

export const CRASH: ToneSpec[] = [
  { time: 0, duration: 0.22, freqStart: 180, freqEnd: 60, wave: 'square', gain: 0.22 },
  { time: 0.05, duration: 0.3, freqStart: 120, freqEnd: 55, wave: 'triangle', gain: 0.18 },
];

export const NEW_BEST: ToneSpec[] = [
  { time: 0, duration: 0.1, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.12 },
  { time: 0.11, duration: 0.1, freqStart: 988, freqEnd: 988, wave: 'square', gain: 0.12 },
  { time: 0.22, duration: 0.3, freqStart: 1319, freqEnd: 1319, wave: 'square', gain: 0.12 },
];

export const SNOW_CUES = { START, CRASH, NEW_BEST };

export function carveHiss(riding: boolean, vx: number): number {
  return riding ? Math.min(1, Math.abs(vx) / CARVE_SPEED) : 0;
}

const NEW_BEST_AFTER_S = 0.6;
const delayed = (tones: ToneSpec[], by: number) =>
  tones.map((tone) => ({ ...tone, time: tone.time + by }));

export function snowCues(before: SnowFlow, after: SnowFlow): ToneSpec[][] {
  if (after.phase === 'riding' && (before.phase === 'title' || before.phase === 'result'))
    return [START];
  if (after.phase === 'result' && before.phase === 'riding') {
    return after.newBest ? [CRASH, delayed(NEW_BEST, NEW_BEST_AFTER_S)] : [CRASH];
  }
  return [];
}

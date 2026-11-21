import type { Tier } from '../core/life/board';
import type { ToneSpec } from './sfx';

export const TICK: ToneSpec[] = [
  { time: 0, duration: 0.03, freqStart: 1400, freqEnd: 900, wave: 'square', gain: 0.05 },
];

export const THROW: ToneSpec[] = [
  { time: 0, duration: 0.16, freqStart: 300, freqEnd: 90, wave: 'triangle', gain: 0.22 },
];

export const DIE_LAND: ToneSpec[] = [
  { time: 0, duration: 0.1, freqStart: 200, freqEnd: 110, wave: 'square', gain: 0.18 },
  { time: 0.06, duration: 0.16, freqStart: 120, freqEnd: 70, wave: 'triangle', gain: 0.12 },
];

export const HOP: ToneSpec[] = [
  { time: 0, duration: 0.05, freqStart: 620, freqEnd: 880, wave: 'triangle', gain: 0.09 },
];

export const LAND: ToneSpec[] = [
  { time: 0, duration: 0.07, freqStart: 400, freqEnd: 600, wave: 'triangle', gain: 0.16 },
  { time: 0.07, duration: 0.13, freqStart: 600, freqEnd: 760, wave: 'triangle', gain: 0.12 },
];

export const CARD: ToneSpec[] = [
  { time: 0, duration: 0.06, freqStart: 880, freqEnd: 1320, wave: 'square', gain: 0.12 },
  { time: 0.07, duration: 0.12, freqStart: 1320, freqEnd: 990, wave: 'square', gain: 0.1 },
];

export const PAYDAY: ToneSpec[] = [
  { time: 0, duration: 0.09, freqStart: 784, freqEnd: 784, wave: 'triangle', gain: 0.14 },
  { time: 0.1, duration: 0.22, freqStart: 1175, freqEnd: 1175, wave: 'triangle', gain: 0.12 },
];

export const SHIELD: ToneSpec[] = [
  { time: 0, duration: 0.1, freqStart: 1319, freqEnd: 1319, wave: 'sine', gain: 0.16 },
  { time: 0.1, duration: 0.4, freqStart: 1760, freqEnd: 1760, wave: 'sine', gain: 0.13 },
];

export const TIER_STINGER: Record<Tier, ToneSpec[]> = {
  great: [
    { time: 0, duration: 0.1, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.16 },
    { time: 0.1, duration: 0.1, freqStart: 1319, freqEnd: 1319, wave: 'square', gain: 0.16 },
    { time: 0.2, duration: 0.28, freqStart: 1568, freqEnd: 1568, wave: 'square', gain: 0.16 },
  ],
  good: [
    { time: 0, duration: 0.1, freqStart: 784, freqEnd: 784, wave: 'triangle', gain: 0.16 },
    { time: 0.1, duration: 0.22, freqStart: 1047, freqEnd: 1047, wave: 'triangle', gain: 0.16 },
  ],
  bad: [
    { time: 0, duration: 0.16, freqStart: 440, freqEnd: 392, wave: 'sawtooth', gain: 0.14 },
    { time: 0.18, duration: 0.26, freqStart: 392, freqEnd: 311, wave: 'sawtooth', gain: 0.14 },
  ],
  terrible: [
    { time: 0, duration: 0.14, freqStart: 330, freqEnd: 311, wave: 'sawtooth', gain: 0.16 },
    { time: 0.14, duration: 0.14, freqStart: 262, freqEnd: 247, wave: 'sawtooth', gain: 0.16 },
    { time: 0.28, duration: 0.42, freqStart: 208, freqEnd: 110, wave: 'sawtooth', gain: 0.18 },
  ],
};

export const EXAM_PASS: ToneSpec[] = [
  { time: 0, duration: 0.1, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.18 },
  { time: 0.1, duration: 0.1, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.18 },
  { time: 0.2, duration: 0.1, freqStart: 1319, freqEnd: 1319, wave: 'square', gain: 0.18 },
  { time: 0.3, duration: 0.5, freqStart: 1568, freqEnd: 1568, wave: 'square', gain: 0.18 },
];

export const EXAM_FAIL: ToneSpec[] = [
  { time: 0, duration: 0.18, freqStart: 392, freqEnd: 349, wave: 'sawtooth', gain: 0.16 },
  { time: 0.2, duration: 0.18, freqStart: 330, freqEnd: 294, wave: 'sawtooth', gain: 0.16 },
  { time: 0.4, duration: 0.4, freqStart: 262, freqEnd: 196, wave: 'sawtooth', gain: 0.16 },
];

export const GOAL_FANFARE: ToneSpec[] = [
  { time: 0, duration: 0.12, freqStart: 523, freqEnd: 523, wave: 'square', gain: 0.16 },
  { time: 0.12, duration: 0.12, freqStart: 659, freqEnd: 659, wave: 'square', gain: 0.16 },
  { time: 0.24, duration: 0.12, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.16 },
  { time: 0.36, duration: 0.6, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.18 },
];

export const WEDDING: ToneSpec[] = [
  { time: 0, duration: 0.95, freqStart: 262, freqEnd: 262, wave: 'sine', gain: 0.12 },
  { time: 0, duration: 0.2, freqStart: 659, freqEnd: 659, wave: 'triangle', gain: 0.18 },
  { time: 0.2, duration: 0.2, freqStart: 784, freqEnd: 784, wave: 'triangle', gain: 0.18 },
  { time: 0.4, duration: 0.55, freqStart: 1047, freqEnd: 1047, wave: 'triangle', gain: 0.2 },
];

export const BABY: ToneSpec[] = [
  { time: 0, duration: 0.09, freqStart: 1047, freqEnd: 1319, wave: 'triangle', gain: 0.16 },
  { time: 0.1, duration: 0.09, freqStart: 1319, freqEnd: 1568, wave: 'triangle', gain: 0.16 },
  { time: 0.2, duration: 0.3, freqStart: 1760, freqEnd: 1760, wave: 'triangle', gain: 0.18 },
];

export const RESULT_FANFARE: ToneSpec[] = [
  { time: 0, duration: 0.14, freqStart: 523, freqEnd: 523, wave: 'square', gain: 0.16 },
  { time: 0.14, duration: 0.14, freqStart: 659, freqEnd: 659, wave: 'square', gain: 0.16 },
  { time: 0.28, duration: 0.14, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.16 },
  { time: 0.42, duration: 0.28, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.18 },
  { time: 0.7, duration: 0.14, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.16 },
  { time: 0.84, duration: 0.14, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.16 },
  { time: 0.98, duration: 0.62, freqStart: 1319, freqEnd: 1319, wave: 'square', gain: 0.18 },
];

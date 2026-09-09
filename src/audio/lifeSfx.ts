// 人生ゲーム's voice: one cue per beat the board already plays.
//
// Data only, like sfx.ts — every entry here is a list of oscillator voices the
// player schedules verbatim, so tuning the game's sound is edits to this file
// and nothing else. The register is deliberately above the BGM's (see
// music.ts): a cue the player is meant to read must not sit in the tune.

import type { Tier } from '../core/life/board';
import type { ToneSpec } from './sfx';

/**
 * One click of the tumbling die. Fires every TUMBLE_TICK for as long as the
 * die is in hand, so it is the quietest thing in the file — a roulette that
 * asserts itself over the music is a drill.
 */
export const TICK: ToneSpec[] = [
  { time: 0, duration: 0.03, freqStart: 1400, freqEnd: 900, wave: 'square', gain: 0.05 },
];

/** The throw: the die leaves the hand and drops. */
export const THROW: ToneSpec[] = [
  { time: 0, duration: 0.16, freqStart: 300, freqEnd: 90, wave: 'triangle', gain: 0.22 },
];

/** The die hitting the board — the thunk under the number. */
export const DIE_LAND: ToneSpec[] = [
  { time: 0, duration: 0.1, freqStart: 200, freqEnd: 110, wave: 'square', gain: 0.18 },
  { time: 0.06, duration: 0.16, freqStart: 120, freqEnd: 70, wave: 'triangle', gain: 0.12 },
];

/** One square of the walk. Once per hop, so it stays light. */
export const HOP: ToneSpec[] = [
  { time: 0, duration: 0.05, freqStart: 620, freqEnd: 880, wave: 'triangle', gain: 0.09 },
];

/** The token settling on the square it walked to. */
export const LAND: ToneSpec[] = [
  { time: 0, duration: 0.07, freqStart: 400, freqEnd: 600, wave: 'triangle', gain: 0.16 },
  { time: 0.07, duration: 0.13, freqStart: 600, freqEnd: 760, wave: 'triangle', gain: 0.12 },
];

/** A card changing hands — drawn, bought, or played. */
export const CARD: ToneSpec[] = [
  { time: 0, duration: 0.06, freqStart: 880, freqEnd: 1320, wave: 'square', gain: 0.12 },
  { time: 0.07, duration: 0.12, freqStart: 1320, freqEnd: 990, wave: 'square', gain: 0.1 },
];

/**
 * A 給料マス paying out: two clean rising notes, a till rather than a stinger.
 * Triangle where CARD is square, so a salary and a card changing hands never
 * sound like each other — the two beats can fall on the same turn.
 */
export const PAYDAY: ToneSpec[] = [
  { time: 0, duration: 0.09, freqStart: 784, freqEnd: 784, wave: 'triangle', gain: 0.14 },
  { time: 0.1, duration: 0.22, freqStart: 1175, freqEnd: 1175, wave: 'triangle', gain: 0.12 },
];

/** おまもり taking the hit: a clean ring, nothing struck. */
export const SHIELD: ToneSpec[] = [
  { time: 0, duration: 0.1, freqStart: 1319, freqEnd: 1319, wave: 'sine', gain: 0.16 },
  { time: 0.1, duration: 0.4, freqStart: 1760, freqEnd: 1760, wave: 'sine', gain: 0.13 },
];

/**
 * What the reveal sounds like, by the tier the landing *dealt* — the same
 * value the popup colors by, so stress souring a great square is heard as
 * well as seen.
 *
 * The extremes get the long cues and the middle two stay short, for the same
 * reason only great and terrible burst particles: a cue that plays the same
 * whatever the board dealt tells the player nothing.
 */
export const TIER_STINGER: Record<Tier, ToneSpec[]> = {
  // Up the major triad, bright and square.
  great: [
    { time: 0, duration: 0.1, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.16 },
    { time: 0.1, duration: 0.1, freqStart: 1319, freqEnd: 1319, wave: 'square', gain: 0.16 },
    { time: 0.2, duration: 0.28, freqStart: 1568, freqEnd: 1568, wave: 'square', gain: 0.16 },
  ],
  // The same good news, said in two notes rather than three.
  good: [
    { time: 0, duration: 0.1, freqStart: 784, freqEnd: 784, wave: 'triangle', gain: 0.16 },
    { time: 0.1, duration: 0.22, freqStart: 1047, freqEnd: 1047, wave: 'triangle', gain: 0.16 },
  ],
  // A wah-wah: two sagging notes, each bending down as it goes.
  bad: [
    { time: 0, duration: 0.16, freqStart: 440, freqEnd: 392, wave: 'sawtooth', gain: 0.14 },
    { time: 0.18, duration: 0.26, freqStart: 392, freqEnd: 311, wave: 'sawtooth', gain: 0.14 },
  ],
  // The dramatic sting: three steps down, the last one falling out from under.
  terrible: [
    { time: 0, duration: 0.14, freqStart: 330, freqEnd: 311, wave: 'sawtooth', gain: 0.16 },
    { time: 0.14, duration: 0.14, freqStart: 262, freqEnd: 247, wave: 'sawtooth', gain: 0.16 },
    { time: 0.28, duration: 0.42, freqStart: 208, freqEnd: 110, wave: 'sawtooth', gain: 0.18 },
  ],
};

/** 合格！ — the four-note ta-da-da-daa. */
export const EXAM_PASS: ToneSpec[] = [
  { time: 0, duration: 0.1, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.18 },
  { time: 0.1, duration: 0.1, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.18 },
  { time: 0.2, duration: 0.1, freqStart: 1319, freqEnd: 1319, wave: 'square', gain: 0.18 },
  { time: 0.3, duration: 0.5, freqStart: 1568, freqEnd: 1568, wave: 'square', gain: 0.18 },
];

/** 不合格… — the sad trombone, three steps down and out. */
export const EXAM_FAIL: ToneSpec[] = [
  { time: 0, duration: 0.18, freqStart: 392, freqEnd: 349, wave: 'sawtooth', gain: 0.16 },
  { time: 0.2, duration: 0.18, freqStart: 330, freqEnd: 294, wave: 'sawtooth', gain: 0.16 },
  { time: 0.4, duration: 0.4, freqStart: 262, freqEnd: 196, wave: 'sawtooth', gain: 0.16 },
];

/** A stage cleared: everyone home, and the next chapter opening. */
export const GOAL_FANFARE: ToneSpec[] = [
  { time: 0, duration: 0.12, freqStart: 523, freqEnd: 523, wave: 'square', gain: 0.16 },
  { time: 0.12, duration: 0.12, freqStart: 659, freqEnd: 659, wave: 'square', gain: 0.16 },
  { time: 0.24, duration: 0.12, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.16 },
  { time: 0.36, duration: 0.6, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.18 },
];

/** 結婚！ — a held root under a rising line, warm rather than bright. */
export const WEDDING: ToneSpec[] = [
  { time: 0, duration: 0.95, freqStart: 262, freqEnd: 262, wave: 'sine', gain: 0.12 },
  { time: 0, duration: 0.2, freqStart: 659, freqEnd: 659, wave: 'triangle', gain: 0.18 },
  { time: 0.2, duration: 0.2, freqStart: 784, freqEnd: 784, wave: 'triangle', gain: 0.18 },
  { time: 0.4, duration: 0.55, freqStart: 1047, freqEnd: 1047, wave: 'triangle', gain: 0.2 },
];

/** 赤ちゃんが生まれる — three small chirps, the last one held. */
export const BABY: ToneSpec[] = [
  { time: 0, duration: 0.09, freqStart: 1047, freqEnd: 1319, wave: 'triangle', gain: 0.16 },
  { time: 0.1, duration: 0.09, freqStart: 1319, freqEnd: 1568, wave: 'triangle', gain: 0.16 },
  { time: 0.2, duration: 0.3, freqStart: 1760, freqEnd: 1760, wave: 'triangle', gain: 0.18 },
];

/** The run is over: the longest cue in the game, under the confetti. */
export const RESULT_FANFARE: ToneSpec[] = [
  { time: 0, duration: 0.14, freqStart: 523, freqEnd: 523, wave: 'square', gain: 0.16 },
  { time: 0.14, duration: 0.14, freqStart: 659, freqEnd: 659, wave: 'square', gain: 0.16 },
  { time: 0.28, duration: 0.14, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.16 },
  { time: 0.42, duration: 0.28, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.18 },
  { time: 0.7, duration: 0.14, freqStart: 784, freqEnd: 784, wave: 'square', gain: 0.16 },
  { time: 0.84, duration: 0.14, freqStart: 1047, freqEnd: 1047, wave: 'square', gain: 0.16 },
  { time: 0.98, duration: 0.62, freqStart: 1319, freqEnd: 1319, wave: 'square', gain: 0.18 },
];

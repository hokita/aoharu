/** One oscillator voice: a pitch sweep with a fixed peak gain. */
export interface ToneSpec {
  /** Seconds from the start of the effect. */
  time: number;
  duration: number;
  freqStart: number;
  freqEnd: number;
  wave: OscillatorType;
  /** Peak gain, pre-envelope. */
  gain: number;
}

/** Short upward chirp — wing beat. */
export const FLAP: ToneSpec[] = [
  { time: 0, duration: 0.09, freqStart: 320, freqEnd: 720, wave: 'triangle', gain: 0.25 },
];

/** Two-note coin ding. */
export const SCORE: ToneSpec[] = [
  { time: 0, duration: 0.08, freqStart: 988, freqEnd: 988, wave: 'square', gain: 0.15 },
  { time: 0.09, duration: 0.22, freqStart: 1319, freqEnd: 1319, wave: 'square', gain: 0.15 },
];

/** Tumbling descent — the fall. */
export const GAME_OVER: ToneSpec[] = [
  { time: 0, duration: 0.18, freqStart: 620, freqEnd: 420, wave: 'square', gain: 0.2 },
  { time: 0.2, duration: 0.18, freqStart: 420, freqEnd: 280, wave: 'square', gain: 0.2 },
  { time: 0.4, duration: 0.45, freqStart: 280, freqEnd: 110, wave: 'square', gain: 0.2 },
];

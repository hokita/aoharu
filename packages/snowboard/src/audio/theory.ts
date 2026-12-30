const BPM = 150;
export const STEPS_PER_BAR = 16;
export const BARS_PER_PHRASE = 4;
export const STEP_SECONDS = 60 / BPM / 4;
export const BAR_SECONDS = STEP_SECONDS * STEPS_PER_BAR;
export const PHRASE_SECONDS = BAR_SECONDS * BARS_PER_PHRASE;
export const SAMPLE_RATE = 44100;

const A4_MIDI = 69;
const A4_HZ = 440;

export function midiToHz(note: number): number {
  return A4_HZ * 2 ** ((note - A4_MIDI) / 12);
}

export type Chord = { bass: number; pad: readonly number[]; arp: readonly number[] };

export const PROGRESSION: readonly Chord[] = [
  { bass: 42, pad: [54, 57, 61, 66], arp: [66, 69, 73, 78] },
  { bass: 38, pad: [50, 57, 62, 66], arp: [62, 66, 69, 74] },
  { bass: 45, pad: [49, 57, 61, 64], arp: [64, 69, 73, 76] },
  { bass: 40, pad: [52, 56, 59, 64], arp: [64, 68, 71, 76] },
];

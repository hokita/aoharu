const SEMITONE_OF: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export interface MelodyNote {
  /** null means a rest. */
  pitch: string | null;
  beats: number;
}

export interface NoteEvent {
  /** Seconds from the start of the melody. */
  time: number;
  duration: number;
  freq: number;
}

export interface Melody {
  events: NoteEvent[];
  /** Seconds for one full pass, rests included. */
  duration: number;
}

export function melodyToEvents(notes: MelodyNote[], bpm: number): Melody {
  const beatSeconds = 60 / bpm;
  const events: NoteEvent[] = [];
  let time = 0;
  for (const note of notes) {
    const duration = note.beats * beatSeconds;
    if (note.pitch !== null) {
      events.push({ time, duration, freq: noteFreq(note.pitch) });
    }
    time += duration;
  }
  return { events, duration: time };
}

const BGM_BPM = 92;

// C-major pentatonic, two answering phrases — light, loopable, stays out of
// the way of the SFX register.
const BGM_MELODY: MelodyNote[] = [
  { pitch: 'E5', beats: 1 },
  { pitch: 'G5', beats: 0.5 },
  { pitch: 'A5', beats: 0.5 },
  { pitch: 'G5', beats: 1 },
  { pitch: 'E5', beats: 1 },
  { pitch: 'D5', beats: 1 },
  { pitch: 'E5', beats: 0.5 },
  { pitch: 'D5', beats: 0.5 },
  { pitch: 'C5', beats: 1.5 },
  { pitch: null, beats: 0.5 },
  { pitch: 'A4', beats: 1 },
  { pitch: 'C5', beats: 0.5 },
  { pitch: 'D5', beats: 0.5 },
  { pitch: 'E5', beats: 1 },
  { pitch: 'G5', beats: 1 },
  { pitch: 'E5', beats: 0.5 },
  { pitch: 'D5', beats: 0.5 },
  { pitch: 'C5', beats: 1 },
  { pitch: 'A4', beats: 1.5 },
  { pitch: null, beats: 0.5 },
];

export function bgmLoop(): Melody {
  return melodyToEvents(BGM_MELODY, BGM_BPM);
}

/** Equal-temperament frequency for a pitch name like "A4" or "F#5". */
export function noteFreq(pitch: string): number {
  const match = /^([A-G])(#?)(\d)$/.exec(pitch);
  if (!match) throw new Error(`bad pitch: ${pitch}`);
  const [, letter, sharp, octave] = match;
  const semitone = SEMITONE_OF[letter] + (sharp ? 1 : 0) + (Number(octave) + 1) * 12;
  const a4 = 9 + 5 * 12; // A4 = midi 69
  return 440 * 2 ** ((semitone - a4) / 12);
}

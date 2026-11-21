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
  pitch: string | null;
  beats: number;
}

export interface NoteEvent {
  time: number;
  duration: number;
  freq: number;
}

export interface Melody {
  events: NoteEvent[];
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

export interface Tune {
  notes: MelodyNote[];
  bpm: number;
}

export const LIFE_THEMES: Tune[] = [
  {
    bpm: 108,
    notes: [
      { pitch: 'E5', beats: 1 },
      { pitch: 'G5', beats: 1 },
      { pitch: 'A5', beats: 1 },
      { pitch: 'G5', beats: 1 },
      { pitch: 'E5', beats: 1 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'E5', beats: 2 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'E5', beats: 1 },
      { pitch: 'G5', beats: 1 },
      { pitch: 'A5', beats: 1 },
      { pitch: 'G5', beats: 1 },
      { pitch: 'E5', beats: 1 },
      { pitch: 'D5', beats: 1.5 },
      { pitch: null, beats: 0.5 },
    ],
  },
  {
    bpm: 96,
    notes: [
      { pitch: 'A4', beats: 1 },
      { pitch: 'C5', beats: 1 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'E5', beats: 1 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'C5', beats: 1 },
      { pitch: 'A4', beats: 2 },
      { pitch: 'C5', beats: 1 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'F5', beats: 1 },
      { pitch: 'E5', beats: 1 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'C5', beats: 1 },
      { pitch: 'A4', beats: 1.5 },
      { pitch: null, beats: 0.5 },
    ],
  },
  {
    bpm: 88,
    notes: [
      { pitch: 'G4', beats: 1 },
      { pitch: 'A4', beats: 0.5 },
      { pitch: 'C5', beats: 0.5 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'C5', beats: 1 },
      { pitch: 'A4', beats: 1 },
      { pitch: 'G4', beats: 1 },
      { pitch: 'E4', beats: 2 },
      { pitch: 'G4', beats: 1 },
      { pitch: 'C5', beats: 1 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'E5', beats: 1 },
      { pitch: 'D5', beats: 1 },
      { pitch: 'C5', beats: 1 },
      { pitch: 'A4', beats: 1.5 },
      { pitch: null, beats: 0.5 },
    ],
  },
];

export const STAGE_THEMES = [0, 0, 0, 1, 2];

export function lifeThemeForStage(stage: number): number {
  if (!Number.isFinite(stage)) return STAGE_THEMES[0];
  return STAGE_THEMES[Math.min(Math.max(Math.trunc(stage), 0), STAGE_THEMES.length - 1)];
}

export function lifeBgmLoop(stage: number): Melody {
  const tune = LIFE_THEMES[lifeThemeForStage(stage)];
  return melodyToEvents(tune.notes, tune.bpm);
}

export function noteFreq(pitch: string): number {
  const match = /^([A-G])(#?)(\d)$/.exec(pitch);
  if (!match) throw new Error(`bad pitch: ${pitch}`);
  const [, letter, sharp, octave] = match;
  const semitone = SEMITONE_OF[letter] + (sharp ? 1 : 0) + (Number(octave) + 1) * 12;
  const a4 = 9 + 5 * 12;
  return 440 * 2 ** ((semitone - a4) / 12);
}

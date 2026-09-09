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

/** A tune and the tempo it is read at. */
export interface Tune {
  notes: MelodyNote[];
  bpm: number;
}

/**
 * 人生ゲーム's three chapters of music: the schoolyard, the campus, and the
 * city. All three sit in the same gentle register as the bird game's loop,
 * under the cues in lifeSfx.ts rather than among them.
 */
export const LIFE_THEMES: Tune[] = [
  // 校舎 — bright and skipping, the fastest of the three.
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
  // キャンパス — the same shape a minor third down, slower and mellower.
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
  // まち — lower and steadier: a walk to work rather than a run to class.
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

/**
 * Which of LIFE_THEMES each stage plays — one entry per STAGES entry, which
 * `lifeAudio.test.ts` holds as an invariant. Indices rather than an import of
 * board.ts: this module stays leaf-level, knowing tunes and nothing else.
 *
 * The three school years share a theme on purpose. The music turns over where
 * the game does — at 大学 and again at 社会人 — so a change of tune means a
 * change of chapter rather than merely another lap of the board.
 */
export const STAGE_THEMES = [0, 0, 0, 1, 2];

/**
 * The theme `stage` plays.
 *
 * Total over a stage off a network document: out of range clamps to an end of
 * the table rather than indexing past it, and a non-number reads as the first
 * stage — silence, or a crash in the scene's BGM swap, would both be worse
 * than the wrong chapter's tune.
 */
export function lifeThemeForStage(stage: number): number {
  if (!Number.isFinite(stage)) return STAGE_THEMES[0];
  return STAGE_THEMES[Math.min(Math.max(Math.trunc(stage), 0), STAGE_THEMES.length - 1)];
}

/** The loop `stage` plays, compiled. */
export function lifeBgmLoop(stage: number): Melody {
  const tune = LIFE_THEMES[lifeThemeForStage(stage)];
  return melodyToEvents(tune.notes, tune.bpm);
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

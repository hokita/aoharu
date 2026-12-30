import type { Variant } from './arrangement.ts';
import { BARS_PER_PHRASE, PROGRESSION, STEPS_PER_BAR } from './theory.ts';

export type Hit = { step: number; velocity: number };
export type Note = { step: number; steps: number; note: number; velocity: number };

const BARS = Array.from({ length: BARS_PER_PHRASE }, (_, bar) => bar);
const barStep = (bar: number, step: number) => bar * STEPS_PER_BAR + step;
const LAST_BAR = BARS_PER_PHRASE - 1;

const KICKS = [0, 2, 10, 11];
const SNARES = [4, 12];
const GHOSTS = [7, 9, 15];
const GHOST_VELOCITY = 0.3;
const FILL_FROM = 8;

export function kitHits(variant: Variant) {
  const filled = (bar: number) => variant === 'fill' && bar === LAST_BAR;
  const kick = BARS.flatMap((bar) =>
    KICKS.filter((step) => !filled(bar) || step < FILL_FROM).map((step) => ({
      step: barStep(bar, step),
      velocity: 1,
    })),
  );
  const groove = (bar: number): Hit[] => [
    ...SNARES.map((step) => ({ step: barStep(bar, step), velocity: 1 })),
    ...GHOSTS.map((step) => ({ step: barStep(bar, step), velocity: GHOST_VELOCITY })),
  ];
  const fill = (bar: number): Hit[] => [
    { step: barStep(bar, 4), velocity: 1 },
    ...Array.from({ length: STEPS_PER_BAR - FILL_FROM }, (_, index) => ({
      step: barStep(bar, FILL_FROM + index),
      velocity: 0.4 + (0.6 * index) / (STEPS_PER_BAR - FILL_FROM - 1),
    })),
  ];
  const snare = BARS.flatMap((bar) => (filled(bar) ? fill(bar) : groove(bar)));
  const crash = variant === 'main' ? [{ step: 0, velocity: 1 }] : [];
  return { kick, snare, crash };
}

const OPEN_HATS = new Set([6, 14]);

function hatVelocity(step: number): number {
  if (step % 4 === 0) return 0.9;
  return step % 2 === 0 ? 0.6 : 0.4;
}

export function hatHits() {
  const steps = BARS.flatMap((bar) =>
    Array.from({ length: STEPS_PER_BAR }, (_, step) => ({ bar, step })),
  );
  const hit = ({ bar, step }: { bar: number; step: number }) => ({
    step: barStep(bar, step),
    velocity: hatVelocity(step),
  });
  return {
    closed: steps.filter(({ step }) => !OPEN_HATS.has(step)).map(hit),
    open: steps.filter(({ step }) => OPEN_HATS.has(step)).map(hit),
  };
}

const BASS_STEPS = [0, 2, 4, 6, 8, 10, 12, 14, 15];
const BASS_OCTAVE_STEPS = new Set([6, 14]);
const FIFTH = 7;
const OCTAVE = 12;

function bassInterval(step: number): number {
  if (BASS_OCTAVE_STEPS.has(step)) return OCTAVE;
  return step === 15 ? FIFTH : 0;
}

export function bassLine(): Note[] {
  return BARS.flatMap((bar) =>
    BASS_STEPS.map((step) => ({
      step: barStep(bar, step),
      steps: step === 15 ? 0.8 : 1.6,
      note: PROGRESSION[bar].bass + bassInterval(step),
      velocity: step === 0 ? 1 : 0.85,
    })),
  );
}

export function padChords(): Note[] {
  return BARS.flatMap((bar) =>
    PROGRESSION[bar].pad.map((note) => ({
      step: barStep(bar, 0),
      steps: STEPS_PER_BAR,
      note,
      velocity: 1,
    })),
  );
}

const ARP_ORDER = [0, 1, 2, 3, 1, 2, 3, 2];

export function arpNotes(): Note[] {
  return BARS.flatMap((bar) =>
    Array.from({ length: STEPS_PER_BAR }, (_, step) => ({
      step: barStep(bar, step),
      steps: 1,
      note: PROGRESSION[bar].arp[ARP_ORDER[step % ARP_ORDER.length]],
      velocity: step % 4 === 0 ? 1 : 0.7,
    })),
  );
}

type Phrasing = readonly (readonly [step: number, steps: number, note: number])[];

const CALL: readonly Phrasing[] = [
  [
    [0, 6, 73],
    [6, 2, 76],
    [8, 4, 78],
    [12, 2, 76],
    [14, 2, 73],
  ],
  [
    [0, 6, 74],
    [6, 2, 73],
    [8, 8, 69],
  ],
  [
    [0, 3, 69],
    [3, 3, 71],
    [6, 2, 73],
    [8, 6, 76],
    [14, 2, 73],
  ],
  [
    [0, 8, 71],
    [8, 4, 68],
    [12, 4, 71],
  ],
];

const ANSWER: readonly Phrasing[] = [
  [
    [0, 6, 78],
    [6, 2, 81],
    [8, 4, 80],
    [12, 4, 76],
  ],
  [
    [0, 4, 74],
    [4, 2, 76],
    [6, 2, 78],
    [8, 8, 81],
  ],
  [
    [0, 4, 80],
    [4, 4, 76],
    [8, 8, 73],
  ],
  [
    [0, 6, 76],
    [6, 2, 74],
    [8, 4, 71],
    [12, 4, 68],
  ],
];

const ECHO: readonly Phrasing[] = [CALL[0], CALL[1], [], []];

function phrasingOf(variant: Variant): readonly Phrasing[] {
  if (variant === 'answer') return ANSWER;
  if (variant === 'echo') return ECHO;
  return CALL;
}

export function leadLine(variant: Variant): Note[] {
  return phrasingOf(variant).flatMap((bar, index) =>
    bar.map(([step, steps, note]) => ({ step: barStep(index, step), steps, note, velocity: 1 })),
  );
}

export const RISER_FROM_STEP = barStep(LAST_BAR, 0);

import type { ClipName } from './clips.ts';

export type Phase =
  | 'ready'
  | 'riding'
  | 'air'
  | 'grind'
  | 'landed'
  | 'wobble'
  | 'fallen'
  | 'finished';

export type RunEvent =
  | 'start'
  | 'takeoff'
  | 'snap'
  | 'clean-landing'
  | 'sketchy-landing'
  | 'crash'
  | 'finish';

export type Run = { phase: Phase; phaseSeconds: number; time: number };

export const LANDED_SECONDS = 0.4;
export const WOBBLE_SECONDS = 0.8;
export const FALLEN_SECONDS = 1.5;
export const FALL_PENALTY_SECONDS = 2;
const MOVES: Record<Phase, Partial<Record<RunEvent, Phase>>> = {
  ready: { start: 'riding' },
  riding: { takeoff: 'air', crash: 'fallen', finish: 'finished' },
  air: {
    'clean-landing': 'landed',
    'sketchy-landing': 'wobble',
    snap: 'grind',
    crash: 'fallen',
    finish: 'finished',
  },
  grind: { takeoff: 'air', crash: 'fallen', finish: 'finished' },
  landed: { takeoff: 'air', crash: 'fallen', finish: 'finished' },
  wobble: { takeoff: 'air', crash: 'fallen', finish: 'finished' },
  fallen: {},
  finished: {},
};

const TIMED: Partial<Record<Phase, { after: number; next: Phase; penalty: number }>> = {
  landed: { after: LANDED_SECONDS, next: 'riding', penalty: 0 },
  wobble: { after: WOBBLE_SECONDS, next: 'riding', penalty: 0 },
  fallen: { after: FALLEN_SECONDS, next: 'riding', penalty: FALL_PENALTY_SECONDS },
};

const CLOCK_STOPPED: Phase[] = ['ready', 'finished'];

export function startRun(): Run {
  return { phase: 'ready', phaseSeconds: 0, time: 0 };
}

export function stepRun(run: Run, event: RunEvent | null, dt: number): Run {
  const moved = event ? MOVES[run.phase][event] : undefined;
  if (moved)
    return {
      phase: moved,
      phaseSeconds: 0,
      time: run.time + (CLOCK_STOPPED.includes(run.phase) ? 0 : dt),
    };
  const time = CLOCK_STOPPED.includes(run.phase) ? run.time : run.time + dt;
  const phaseSeconds = run.phaseSeconds + dt;
  const timed = TIMED[run.phase];
  if (timed && phaseSeconds >= timed.after - 1e-9) {
    return { phase: timed.next, phaseSeconds: 0, time: time + timed.penalty };
  }
  return { ...run, phaseSeconds, time };
}

export function isMoving(run: Run): boolean {
  return ['riding', 'air', 'grind', 'landed', 'wobble'].includes(run.phase);
}

export function isTouchdown(phase: Phase): boolean {
  return phase === 'landed' || phase === 'wobble';
}

const PHASE_CLIP: Record<Phase, ClipName> = {
  ready: 'ready',
  riding: 'stance',
  air: 'jump',
  grind: 'grind',
  landed: 'landing',
  wobble: 'wobble',
  fallen: 'fall',
  finished: 'stance',
};

export function clipFor(run: Run): ClipName {
  return PHASE_CLIP[run.phase];
}

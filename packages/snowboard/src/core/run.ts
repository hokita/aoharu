import type { ClipName } from './clips.ts';

export type Phase = 'ready' | 'riding' | 'air' | 'landed' | 'fallen' | 'finished';

export type RunEvent = 'start' | 'takeoff' | 'clean-landing' | 'crash' | 'finish';

export type Run = { phase: Phase; phaseSeconds: number; time: number };

export const LANDED_SECONDS = 0.4;
export const FALLEN_SECONDS = 1.5;
export const FALL_PENALTY_SECONDS = 2;
const CARVE_CLIP_EDGE = 0.3;

const MOVES: Record<Phase, Partial<Record<RunEvent, Phase>>> = {
  ready: { start: 'riding' },
  riding: { takeoff: 'air', crash: 'fallen', finish: 'finished' },
  air: { 'clean-landing': 'landed', crash: 'fallen', finish: 'finished' },
  landed: { takeoff: 'air', crash: 'fallen', finish: 'finished' },
  fallen: {},
  finished: {},
};

const TIMED: Partial<Record<Phase, { after: number; next: Phase; penalty: number }>> = {
  landed: { after: LANDED_SECONDS, next: 'riding', penalty: 0 },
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
  return run.phase === 'riding' || run.phase === 'air' || run.phase === 'landed';
}

const PHASE_CLIP: Record<Phase, ClipName> = {
  ready: 'stance',
  riding: 'stance',
  air: 'jump',
  landed: 'landing',
  fallen: 'fall',
  finished: 'stance',
};

export function clipFor(run: Run, edge: number): ClipName {
  if (run.phase !== 'riding') return PHASE_CLIP[run.phase];
  if (edge <= -CARVE_CLIP_EDGE) return 'carve_left';
  if (edge >= CARVE_CLIP_EDGE) return 'carve_right';
  return 'stance';
}

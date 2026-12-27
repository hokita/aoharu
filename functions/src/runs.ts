const MIN_PIPE_SPACING_PX = 220;
const PIPE_SPEED_PX_PER_S = 180;

export const MIN_MS_PER_PIPE = Math.floor((MIN_PIPE_SPACING_PX / PIPE_SPEED_PX_PER_S) * 1000);

export interface StoredRun {
  uid: string;
  startedAt: number;
  used: boolean;
}

export function runProblem(
  run: StoredRun | null,
  uid: string,
  score: number,
  now: number,
): string | null {
  if (run === null) return 'unknown run';
  if (run.uid !== uid) return 'not your run';
  if (run.used) return 'run already used';
  if (now - run.startedAt < score * MIN_MS_PER_PIPE) return 'too fast';
  return null;
}

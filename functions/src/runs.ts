import { maxSnowScore } from './snowRules';

const MIN_PIPE_SPACING_PX = 220;
const PIPE_SPEED_PX_PER_S = 180;

export const MIN_MS_PER_PIPE = Math.floor((MIN_PIPE_SPACING_PX / PIPE_SPEED_PX_PER_S) * 1000);

interface GameRule {
  maxScore: number;
  tooFast(score: number, elapsedMs: number): boolean;
}

export const GAME_RULES = {
  bird: {
    maxScore: 999,
    tooFast: (score, elapsedMs) => elapsedMs < score * MIN_MS_PER_PIPE,
  },
  snow: {
    maxScore: 99_999,
    tooFast: (score, elapsedMs) => score > maxSnowScore(elapsedMs),
  },
} as const satisfies Record<string, GameRule>;

export type GameKey = keyof typeof GAME_RULES;

export const DEFAULT_GAME: GameKey = 'bird';

export function isGameKey(value: unknown): value is GameKey {
  return typeof value === 'string' && Object.hasOwn(GAME_RULES, value);
}

export interface StoredRun {
  uid: string;
  startedAt: number;
  used: boolean;
  gameKey: GameKey;
}

export interface RunClaim {
  uid: string;
  gameKey: GameKey;
  score: number;
}

export function runProblem(run: StoredRun | null, claim: RunClaim, now: number): string | null {
  if (run === null) return 'unknown run';
  if (run.uid !== claim.uid) return 'not your run';
  if (run.gameKey !== claim.gameKey) return 'wrong game';
  if (run.used) return 'run already used';
  if (GAME_RULES[claim.gameKey].tooFast(claim.score, now - run.startedAt)) return 'too fast';
  return null;
}

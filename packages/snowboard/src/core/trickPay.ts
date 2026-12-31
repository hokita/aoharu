import { trickName } from './hud.ts';
import { payTrick, type Score } from './score.ts';
import type { Trick } from './spin.ts';

export function payInto(score: Score, trick: Trick | null): { score: Score; trick: Trick | null } {
  if (!trick) return { score, trick };
  const paid = payTrick(score, trickName(trick), trick.points);
  return { score: paid.score, trick: { ...trick, points: paid.points } };
}

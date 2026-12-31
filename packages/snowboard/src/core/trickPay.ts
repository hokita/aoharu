import { payTrick, type Score } from './score.ts';
import type { Trick } from './spin.ts';

function trickKey({ switchStance, halfTurns, flip, flips, grab, grind, press }: Trick): string {
  return JSON.stringify([
    switchStance,
    halfTurns,
    flip,
    flips,
    grab,
    grind && [grind.kind, grind.slide, grind.press],
    press && [press.end, press.halfTurns, press.nollie],
  ]);
}

export function payInto(score: Score, trick: Trick | null): { score: Score; trick: Trick | null } {
  if (!trick) return { score, trick };
  const paid = payTrick(score, trickKey(trick), trick.points);
  return { score: paid.score, trick: { ...trick, points: paid.points } };
}

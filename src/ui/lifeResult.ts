// The result panel's one ranking row, as a string.
//
// Pure and parameterised on the total rather than built inline in the scene,
// because the ceremony counts that total up from zero: the same row is drawn
// many times over one reveal, and every draw has to agree on everything
// *except* the number. Keeping the format in one place is what makes the
// count-up and the settled row impossible to drift apart.

/** After the total on the row belonging to whoever is looking at it. */
export const MINE_SUFFIX = '（あなた）';

export interface ResultRow {
  /** 1-based place, as the row prints it. */
  rank: number;
  name: string;
  /** The family and award emoji, already concatenated in draw order. */
  badges: string;
  total: number;
  /** Whether this row is the reader's own. */
  mine: boolean;
}

/** 「1位  なまえ💍👶🏅  1234（あなた）」 */
export function resultRowText(row: ResultRow, total = row.total): string {
  return `${row.rank}位  ${row.name}${row.badges}  ${total}${row.mine ? MINE_SUFFIX : ''}`;
}

/**
 * The totals a count-up passes through, given the eased progress `t` in
 * [0, 1] and the total it settles on.
 *
 * Whole numbers only — a score is a whole number, and a row flickering
 * through decimals reads as broken rather than as counting. Clamped at both
 * ends so a tween that overshoots (Back and Elastic easings do) can never
 * print a total above the one the row settles on, or a negative one.
 */
export function countUpTotal(total: number, t: number): number {
  if (!Number.isFinite(t)) return total;
  const at = Math.round(total * Math.min(1, Math.max(0, t)));
  const bounded = total < 0 ? Math.max(total, Math.min(0, at)) : Math.min(total, Math.max(0, at));
  // `Math.round(-800 * 0)` is -0, which every arithmetic bound below carries
  // through. Normalised so the zero a count-up starts from is one value.
  return bounded === 0 ? 0 : bounded;
}

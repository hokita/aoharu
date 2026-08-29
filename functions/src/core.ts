// Pure leaderboard logic — no Firebase imports, unit-tested without emulators.

export const TOP_N = 5;
/** Must match MAX_SCORE in src/core/leaderboard.ts — the client mirrors it
 * so a run it cannot submit is never offered a name prompt. */
export const MAX_SCORE = 999;
export const MAX_NAME_LENGTH = 10;

export interface Entry {
  name: string;
  score: number;
  /** Epoch milliseconds of submission. */
  at: number;
}

/**
 * Inserts `candidate` into the board: descending by score, ties broken by
 * earlier submission (the sort is stable and the candidate is appended last,
 * so existing entries stay ahead at equal score), trimmed to TOP_N.
 */
export function applyScore(
  entries: Entry[],
  candidate: Entry,
): { entries: Entry[]; qualified: boolean } {
  const merged = [...entries, candidate];
  merged.sort((a, b) => b.score - a.score);
  const top = merged.slice(0, TOP_N);
  return { entries: top, qualified: top.includes(candidate) };
}

export function isValidScore(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_SCORE;
}

/** Returns the cleaned name, or null if nothing valid remains. */
export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  const length = [...cleaned].length;
  return length >= 1 && length <= MAX_NAME_LENGTH ? cleaned : null;
}

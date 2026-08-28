// Pure client-side leaderboard logic. Mirrors the authoritative rules in
// functions/src/core.ts — the server re-checks everything; this exists so
// the UI can decide locally whether to prompt for a name.

export const BIRD_GAME_KEY = 'bird';
export const TOP_N = 5;
export const MAX_NAME_LENGTH = 10;

export interface Entry {
  name: string;
  score: number;
  /** Epoch milliseconds of submission. */
  at: number;
}

/** `entries` is the fetched board, sorted descending (the server invariant). */
export function qualifies(entries: Entry[], score: number): boolean {
  if (score < 1) return false;
  if (entries.length < TOP_N) return true;
  return score > entries[entries.length - 1].score;
}

/** Returns the cleaned name, or null if nothing valid remains. */
export function sanitizeName(raw: string): string | null {
  const cleaned = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  const length = [...cleaned].length;
  return length >= 1 && length <= MAX_NAME_LENGTH ? cleaned : null;
}

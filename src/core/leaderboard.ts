// Pure client-side leaderboard logic. Mirrors the authoritative rules in
// functions/src/core.ts — the server re-checks everything; this exists so
// the UI can decide locally whether to prompt for a name.

export const BIRD_GAME_KEY = 'bird';
export const TOP_N = 5;
export const MAX_NAME_LENGTH = 10;
/** Must match MAX_SCORE in functions/src/core.ts — the server rejects above it. */
export const MAX_SCORE = 999;

export interface Entry {
  name: string;
  score: number;
  /** Epoch milliseconds of submission. */
  at: number;
}

/**
 * Whether `score` earns a place, and so a name prompt. `entries` is the
 * fetched board, sorted descending (the server invariant).
 *
 * The server bound is mirrored here on purpose: submitScore rejects anything
 * above MAX_SCORE, so prompting for one would ask the player to name a run
 * that can only end in a failure message.
 */
export function qualifies(entries: Entry[], score: number): boolean {
  if (score < 1 || score > MAX_SCORE) return false;
  if (entries.length < TOP_N) return true;
  return score > entries[entries.length - 1].score;
}

/**
 * Truncates to `max` code points. Spreading the string iterates by code
 * point, so a surrogate pair is never split in half the way slice() would.
 */
export function trimToCodePoints(value: string, max: number): string {
  const chars = [...value];
  return chars.length <= max ? value : chars.slice(0, max).join('');
}

/** Characters the server drops before it measures a name. */
const FORMATTING = /[\p{Cc}\p{Cf}]/gu;

/**
 * What the name field should hold for the text typed so far.
 *
 * The limit has to be measured on what survives sanitizing, not on the raw
 * keystrokes: ten zero-width spaces followed by 鳥 is one character to the
 * server, and trimming the raw string first would keep only the invisible
 * ten and leave a field that cannot be submitted at all. Leading whitespace
 * goes for the same reason — the server would strip it.
 */
export function clampFieldValue(raw: string, max: number = MAX_NAME_LENGTH): string {
  return trimToCodePoints(raw.replace(FORMATTING, '').trimStart(), max);
}

/**
 * Which row is the player's own submission, or -1 if none is.
 *
 * Scans from the bottom: applyScore appends the candidate before a stable
 * sort, so when a submission ties an existing entry on both name and score,
 * the player's is the later of the two. Matching forward would gild the
 * stranger's row instead.
 */
export function highlightIndexOf(
  entries: Entry[],
  highlight: { name: string; score: number } | undefined,
): number {
  if (highlight === undefined) return -1;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].name === highlight.name && entries[i].score === highlight.score) return i;
  }
  return -1;
}

/**
 * Every character a rendered board draws. Player names are arbitrary text,
 * so their Zen Maru Gothic unicode-range subsets cannot be preloaded from a
 * fixed sample the way the UI labels are — they have to be loaded per board.
 */
export function glyphsOf(entries: Entry[]): string {
  return entries.map((e) => `${e.name}${e.score}`).join('');
}

/**
 * The cleaned value, or null if nothing usable remains inside `max` code
 * points. `sanitizeName` is this with the leaderboard's own limit; the survey
 * passes its own, so the measuring lives in one place.
 */
export function sanitizeField(raw: string, max: number): string | null {
  const cleaned = raw.replace(FORMATTING, '').trim();
  const length = [...cleaned].length;
  return length >= 1 && length <= max ? cleaned : null;
}

/** Returns the cleaned name, or null if nothing valid remains. */
export function sanitizeName(raw: string): string | null {
  return sanitizeField(raw, MAX_NAME_LENGTH);
}

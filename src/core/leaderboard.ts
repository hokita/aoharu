export const BIRD_GAME_KEY = 'bird';
const TOP_N = 5;
export const MAX_NAME_LENGTH = 10;
export const MAX_SCORE = 999;

export interface Entry {
  name: string;
  score: number;
  at: number;
}

export function qualifies(entries: Entry[], score: number): boolean {
  if (score < 1 || score > MAX_SCORE) return false;
  if (entries.length < TOP_N) return true;
  return score > entries[entries.length - 1].score;
}

export function trimToCodePoints(value: string, max: number): string {
  const chars = [...value];
  return chars.length <= max ? value : chars.slice(0, max).join('');
}

const FORMATTING = /[\p{Cc}\p{Cf}]/gu;

export function clampFieldValue(raw: string, max: number = MAX_NAME_LENGTH): string {
  return trimToCodePoints(raw.replace(FORMATTING, '').trimStart(), max);
}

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

export function glyphsOf(entries: Entry[]): string {
  return entries.map((e) => `${e.name}${e.score}`).join('');
}

export function sanitizeField(raw: string, max: number): string | null {
  const cleaned = raw.replace(FORMATTING, '').trim();
  const length = [...cleaned].length;
  return length >= 1 && length <= max ? cleaned : null;
}

export function sanitizeName(raw: string): string | null {
  return sanitizeField(raw, MAX_NAME_LENGTH);
}

export type Submission = 'skip' | 'ranked' | 'name' | 'silent';

export function submissionFor(entries: Entry[], score: number, storedName: string): Submission {
  if (!Number.isInteger(score) || score < 1 || score > MAX_SCORE) return 'skip';
  if (qualifies(entries, score)) return 'ranked';
  return sanitizeName(storedName) === null ? 'name' : 'silent';
}

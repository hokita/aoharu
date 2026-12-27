export const BIRD_GAME_KEY = 'bird';
const TOP_N = 5;
export const MAX_NAME_LENGTH = 10;
export const MAX_SCORE = 999;

export interface Entry {
  name: string;
  score: number;
  at: number;
  uid?: string;
}

export function qualifies(entries: Entry[], score: number, uid: string): boolean {
  if (score < 1 || score > MAX_SCORE) return false;
  const held = entries.find((entry) => entry.uid === uid);
  if (held !== undefined && held.score >= score) return false;
  const others = entries
    .filter((entry) => entry !== held)
    .map((entry) => entry.score)
    .sort((a, b) => b - a);
  return others.length < TOP_N || score > others[TOP_N - 1];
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

export function submissionFor(
  entries: Entry[],
  uid: string,
  score: number,
  storedName: string,
): Submission {
  if (!Number.isInteger(score) || score < 1 || score > MAX_SCORE) return 'skip';
  if (qualifies(entries, score, uid)) return 'ranked';
  return sanitizeName(storedName) === null ? 'name' : 'silent';
}

function isFields(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseEntry(value: unknown): Entry | null {
  if (!isFields(value)) return null;
  const { name, score, at, uid } = value;
  if (typeof name !== 'string' || typeof score !== 'number' || typeof at !== 'number') return null;
  return typeof uid === 'string' ? { name, score, at, uid } : { name, score, at };
}

export function parseEntries(data: unknown): Entry[] {
  return Array.isArray(data) ? data.flatMap((value) => parseEntry(value) ?? []) : [];
}

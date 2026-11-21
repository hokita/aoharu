export const TOP_N = 5;
export const MAX_SCORE = 999;
export const MAX_NAME_LENGTH = 10;

export interface Entry {
  name: string;
  score: number;
  at: number;
}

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

export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  const length = [...cleaned].length;
  return length >= 1 && length <= MAX_NAME_LENGTH ? cleaned : null;
}

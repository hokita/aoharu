const TOP_N = 5;
const MAX_SCORE = 999;
const MAX_NAME_LENGTH = 10;

interface Entry {
  name: string;
  score: number;
  at: number;
}

export interface BoardEntry extends Entry {
  uid?: string;
}

export function applyBest(
  entries: BoardEntry[],
  candidate: BoardEntry & { uid: string },
): { entries: BoardEntry[]; qualified: boolean } {
  const held = entries.find((entry) => entry.uid === candidate.uid);
  if (held !== undefined && held.score >= candidate.score) return { entries, qualified: false };

  const others = entries.filter((entry) => entry !== held);
  const top = [...others, candidate].sort((a, b) => b.score - a.score).slice(0, TOP_N);
  if (!top.includes(candidate)) return { entries, qualified: false };
  return { entries: top, qualified: true };
}

const TOKYO_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const THURSDAY = 4;

export function periodKey(date: Date): string {
  const tokyo = new Date(date.getTime() + TOKYO_OFFSET_MS);
  const day = tokyo.getUTCDay() || 7;
  const thursday = Date.UTC(
    tokyo.getUTCFullYear(),
    tokyo.getUTCMonth(),
    tokyo.getUTCDate() + THURSDAY - day,
  );
  const year = new Date(thursday).getUTCFullYear();
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / DAY_MS / 7) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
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

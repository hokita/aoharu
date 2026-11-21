import { MAX_NAME_LENGTH, sanitizeField } from './leaderboard';
import { STAGE_NAMES, TIERS, type Tier } from './life/board';

export const MAX_TEXT_LENGTH = 20;

export const STAGE_CHOICES: readonly string[] = STAGE_NAMES;

export interface TierChoice {
  value: Tier;
  label: string;
}

const TIER_LABELS: Record<Tier, string> = {
  great: 'すごくいいこと',
  good: 'いいこと',
  bad: 'わるいこと',
  terrible: 'すごくわるいこと',
};

export const TIER_CHOICES: readonly TierChoice[] = TIERS.map((value) => ({
  value,
  label: TIER_LABELS[value],
}));

export interface Suggestion {
  text: string;
  stage: string;
  tier: Tier;
  name: string;
}

export interface RawSuggestion {
  text?: unknown;
  stage?: unknown;
  tier?: unknown;
  name?: unknown;
}

const isTier = (value: unknown): value is Tier =>
  typeof value === 'string' && (TIERS as readonly string[]).includes(value);

export function sanitizeSuggestion(raw: RawSuggestion): Suggestion | null {
  const text = typeof raw.text === 'string' ? sanitizeField(raw.text, MAX_TEXT_LENGTH) : null;
  if (text === null) return null;

  if (typeof raw.stage !== 'string' || !STAGE_CHOICES.includes(raw.stage)) return null;
  if (!isTier(raw.tier)) return null;

  const name = typeof raw.name === 'string' ? sanitizeField(raw.name, MAX_NAME_LENGTH) : null;

  return { text, stage: raw.stage, tier: raw.tier, name: name ?? '' };
}

export function sameSuggestion(a: Suggestion, b: Suggestion): boolean {
  return a.text === b.text && a.stage === b.stage && a.tier === b.tier && a.name === b.name;
}

export interface PendingSubmission {
  id: string;
  suggestion: Suggestion;
}

export function parsePending(raw: unknown): PendingSubmission | null {
  if (typeof raw !== 'string' || raw === '') return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const { id, suggestion } = parsed as { id?: unknown; suggestion?: unknown };
  if (typeof id !== 'string' || id === '') return null;

  const sanitized = sanitizeSuggestion((suggestion ?? {}) as RawSuggestion);
  if (sanitized === null) return null;

  return { id, suggestion: sanitized };
}

// What a player may send in through the survey, and nothing about how it is
// asked for or where it is stored. Pure, like core/leaderboard.ts: the page
// wires it to the DOM and firebase.ts writes the result.

import { MAX_NAME_LENGTH, sanitizeField } from './leaderboard';
import { STAGE_NAMES, TIERS, type Tier } from './life/board';

/**
 * The cap on an event's text, in code points.
 *
 * Sized from the pools themselves: the longest label in board.ts is
 * 「お祝い会をひらいてもらう」 at 12 characters, so 20 leaves room for a longer
 * idea while keeping a pasted essay out of a slot the board has to draw.
 */
export const MAX_TEXT_LENGTH = 20;

/**
 * The stages the form offers — board.ts's own, in board order.
 *
 * Derived rather than written out, for the same reason LIFE_GLYPHS is: a
 * sixth stage must not be addable to the board and then quietly go
 * unasked-about here.
 */
export const STAGE_CHOICES: readonly string[] = STAGE_NAMES;

export interface TierChoice {
  value: Tier;
  /** How the tier is asked about — a child answers this, not `value`. */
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

/** One submission, as it is stored (minus the server's own `createdAt`). */
export interface Suggestion {
  text: string;
  /** One of STAGE_CHOICES. Stored as the name, never as an index. */
  stage: string;
  tier: Tier;
  /** '' when the player did not give one. */
  name: string;
}

/** The form's fields as the DOM hands them over — anything, in principle. */
export interface RawSuggestion {
  text?: unknown;
  stage?: unknown;
  tier?: unknown;
  name?: unknown;
}

const isTier = (value: unknown): value is Tier =>
  typeof value === 'string' && (TIERS as readonly string[]).includes(value);

/**
 * The submission this form describes, or null if it is not one.
 *
 * Total over garbage, like `cardById` and `partnerOf`: the DOM is editable by
 * whoever is looking at it, so a stage or tier the board has never heard of
 * is a value this has to reject rather than a case that cannot happen.
 */
export function sanitizeSuggestion(raw: RawSuggestion): Suggestion | null {
  const text = typeof raw.text === 'string' ? sanitizeField(raw.text, MAX_TEXT_LENGTH) : null;
  if (text === null) return null;

  if (typeof raw.stage !== 'string' || !STAGE_CHOICES.includes(raw.stage)) return null;
  if (!isTier(raw.tier)) return null;

  // A name is optional, so an unusable one is dropped rather than fatal —
  // losing the credit beats losing the idea.
  const name = typeof raw.name === 'string' ? sanitizeField(raw.name, MAX_NAME_LENGTH) : null;

  return { text, stage: raw.stage, tier: raw.tier, name: name ?? '' };
}

/**
 * Whether two sanitized suggestions describe the same submission.
 *
 * This is what tells a retry apart from a new idea. survey/main.ts mints a
 * document id per submission and reuses it across a retry so a slow write
 * cannot land twice (see firebase.ts's `submitSuggestion`) — but an id is an
 * idempotency key for one exact payload, not for the session. The moment any
 * field the player can edit changes, retrying with the old id would send the
 * new text as an update to a create-only document, which the rules reject.
 * Comparing all four fields is what keeps "reuse the id" honest.
 */
export function sameSuggestion(a: Suggestion, b: Suggestion): boolean {
  return a.text === b.text && a.stage === b.stage && a.tier === b.tier && a.name === b.name;
}

/** The `pending` id/suggestion pair, as survey/main.ts persists it across a reload. */
export interface PendingSubmission {
  id: string;
  suggestion: Suggestion;
}

/**
 * The pending submission `raw` describes, or null if it is not one.
 *
 * Total over garbage, like `sanitizeSuggestion` and `cardById`: this is
 * whatever `sessionStorage` handed back, and storage is editable by whoever
 * is looking at it — malformed JSON, a missing or non-string id, or a
 * suggestion `sanitizeSuggestion` itself rejects are all just null here, not
 * thrown errors. Reuses `sanitizeSuggestion` for the suggestion half rather
 * than re-validating it by hand.
 */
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

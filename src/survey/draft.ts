// What the survey form is holding, and what to say when it is not finished.
//
// Kept apart from core/suggestion.ts because the two answer different
// questions: sanitizeSuggestion answers "is this a legal document", which is
// what the network and the rules care about, while this answers "what should
// the player be told", which is what the page cares about. Pure, so the
// wording is testable without a DOM.

import type { Tier } from '../core/life/board';

export interface Draft {
  text: string;
  /** One of STAGE_CHOICES, or null while nothing is picked. */
  stage: string | null;
  tier: Tier | null;
  name: string;
}

export const EMPTY_DRAFT: Draft = { text: '', stage: null, tier: null, name: '' };

/**
 * The nudge to show, or null when the draft can be sent.
 *
 * One message at a time, in the order the fields are laid out: a list of
 * everything still missing reads as a scolding, and the player is going to
 * fix them top to bottom anyway.
 */
export function draftError(draft: Draft): string | null {
  if (draft.text.trim() === '') return 'イベントをかいてね';
  if (draft.stage === null) return 'いつのことかをえらんでね';
  if (draft.tier === null) return 'いいことか、わるいことかをえらんでね';
  return null;
}

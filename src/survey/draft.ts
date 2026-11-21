import type { Tier } from '../core/life/board';

export interface Draft {
  text: string;
  stage: string | null;
  tier: Tier | null;
  name: string;
}

export const EMPTY_DRAFT: Draft = { text: '', stage: null, tier: null, name: '' };

export function draftError(draft: Draft): string | null {
  if (draft.text.trim() === '') return 'イベントをかいてね';
  if (draft.stage === null) return 'いつのことかをえらんでね';
  if (draft.tier === null) return 'いいことか、わるいことかをえらんでね';
  return null;
}

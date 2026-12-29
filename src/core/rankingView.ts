import type { Entry } from '@aoharu/life-core';

export const RANKING_ROWS = 5;
const LOADING_NAME = '...';
const FAILED = 'ランキングを取得できませんでした';
const EMPTY = 'まだ だれも とうろくしていません';

export type BoardState = 'loading' | 'failed' | Entry[];

interface RankingRow {
  rank: string;
  name: string;
  score: string;
}

export interface RankingView {
  rows: RankingRow[];
  status: string | null;
  retry: boolean;
}

export function rankingView(state: BoardState, format: (score: number) => string): RankingView {
  if (state === 'loading') {
    const rows = Array.from({ length: RANKING_ROWS }, (_, i) => ({
      rank: `${i + 1}`,
      name: LOADING_NAME,
      score: '',
    }));
    return { rows, status: null, retry: false };
  }
  if (state === 'failed') return { rows: [], status: FAILED, retry: true };
  if (state.length === 0) return { rows: [], status: EMPTY, retry: false };
  const rows = state.slice(0, RANKING_ROWS).map((entry, i) => ({
    rank: `${i + 1}`,
    name: entry.name,
    score: format(entry.score),
  }));
  return { rows, status: null, retry: false };
}

export async function loadBoard(
  fetch: () => Promise<Entry[]>,
  show: (state: BoardState) => void,
  isCurrent: () => boolean,
  known: BoardState = 'loading',
): Promise<void> {
  show(known);
  let state: BoardState;
  try {
    state = await fetch();
  } catch {
    state = 'failed';
  }
  if (isCurrent()) show(state);
}

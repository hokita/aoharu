import type { LifeState } from '@aoharu/life-core';
import { childrenOf, jobById, partnerOf, rankPlayers } from '@aoharu/life-core';
import type { ResultRow } from '../../lifeResult';
import { RANK_MEDAL_TINTS } from '../../lifeTheme';
import { awardBadges, familyBadges } from '../badges';

export interface ResultLine {
  row: number;
  entry: ResultRow;
  tint: number | null;
  seat: number;
  job: string | null;
}

export function resultLines(
  state: LifeState,
  mine: number | null,
  seatOf: (player: number) => number,
): ResultLine[] {
  return rankPlayers(state).map((standing, row) => {
    const ranked = state.players[standing.index];
    return {
      row,
      entry: {
        rank: row + 1,
        name: standing.name,
        badges: [
          ...familyBadges(partnerOf(ranked), childrenOf(ranked)),
          ...awardBadges(standing.awards),
        ],
        total: standing.total,
        mine: standing.index === mine,
      },
      tint: RANK_MEDAL_TINTS[row] ?? null,
      seat: seatOf(standing.index),
      job: jobById(ranked.job)?.label ?? null,
    };
  });
}

const TIE_JOIN = ' と ';
const WINNER_SUFFIX = ' が 1位';
const FINISHED = 'ゴール';
const JOB_JOIN = ' · ';
export const RESULT_VIEW_COPY = [TIE_JOIN, WINNER_SUFFIX, FINISHED, JOB_JOIN];

export function resultHeading(lines: readonly ResultLine[]): string {
  const top = lines[0]?.entry.total;
  const winners = lines.filter((line) => line.entry.total === top).map((line) => line.entry.name);
  return `${winners.join(TIE_JOIN)}${WINNER_SUFFIX}`;
}

export function resultCaption(lines: readonly ResultLine[]): string {
  const job = lines[0]?.job;
  return job ? `${FINISHED}${JOB_JOIN}${job}` : FINISHED;
}

export function totalOf(lines: ResultLine[]): number {
  return lines.find((line) => line.entry.mine)?.entry.total ?? 0;
}

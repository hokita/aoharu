import type { LifeState } from '@aoharu/life-core';
import { childrenOf, partnerOf, rankPlayers } from '@aoharu/life-core';
import type { ResultRow } from '../../lifeResult';
import { RANK_MEDAL_TINTS } from '../../lifeTheme';
import { awardBadges, familyBadges } from '../badges';

export interface ResultLine {
  row: number;
  entry: ResultRow;
  tint: number | null;
  seat: number;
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
    };
  });
}

export function totalOf(lines: ResultLine[]): number {
  return lines.find((line) => line.entry.mine)?.entry.total ?? 0;
}

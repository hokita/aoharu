import { awardBadge } from '../../../core/life/awards';
import { childrenOf, familyBadge, partnerOf } from '../../../core/life/romance';
import { rankPlayers } from '../../../core/life/room';
import type { LifeState } from '../../../core/life/state';
import type { ResultRow } from '../../lifeResult';
import { RANK_MEDAL_TINTS } from '../../lifeTheme';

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
    const family = familyBadge(partnerOf(ranked), childrenOf(ranked));
    return {
      row,
      entry: {
        rank: row + 1,
        name: standing.name,
        badges: `${family}${awardBadge(standing.awards)}`,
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

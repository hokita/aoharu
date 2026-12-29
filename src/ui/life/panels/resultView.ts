import type { LifeState } from '@aoharu/life-core';
import { childrenOf, jobById, partnerNameOf, partnerOf, rankPlayers } from '@aoharu/life-core';
import type { ResultRow } from '../../lifeResult';
import { RANK_MEDAL_TINTS } from '../../lifeTheme';
import { TYPE, type TypeStep } from '../../typeScale';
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
  const standings = rankPlayers(state);
  return standings.map((standing, row) => {
    const ranked = state.players[standing.index];
    const rank = 1 + standings.filter((other) => other.total > standing.total).length;
    return {
      row,
      entry: {
        rank,
        name: standing.name,
        badges: [
          ...familyBadges(partnerOf(ranked), childrenOf(ranked), partnerNameOf(ranked)),
          ...awardBadges(standing.awards),
        ],
        total: standing.total,
        mine: standing.index === mine,
      },
      tint: RANK_MEDAL_TINTS[rank - 1] ?? null,
      seat: seatOf(standing.index),
      job: jobById(ranked.job)?.label ?? null,
    };
  });
}

const TIE_JOIN = ' と ';
const WINNER_SUFFIX = ' が 1位';
const OTHERS = (count: number) => `他${count}人`;
const FINISHED = 'ゴール';
const JOB_JOIN = ' · ';
export const RESULT_VIEW_COPY = [TIE_JOIN, WINNER_SUFFIX, FINISHED, JOB_JOIN, OTHERS(3)];

function winnersOf(lines: readonly ResultLine[]): string[] {
  const top = lines[0]?.entry.total;
  return lines.filter((line) => line.entry.total === top).map((line) => line.entry.name);
}

export function resultHeading(lines: readonly ResultLine[]): string {
  return `${winnersOf(lines).join(TIE_JOIN)}${WINNER_SUFFIX}`;
}

export type MeasureText = (text: string, size: TypeStep) => number;

export interface HeadingLayout {
  text: string;
  size: TypeStep;
}

const HEADING_SIZES: TypeStep[] = [TYPE.title, TYPE.label];
const SMALLEST_HEADING = TYPE.label;

export function resultHeadingLayout(
  lines: readonly ResultLine[],
  measure: MeasureText,
  maxWidth: number,
): HeadingLayout {
  const oneLine = resultHeading(lines);
  for (const size of HEADING_SIZES) {
    if (measure(oneLine, size) <= maxWidth) return { text: oneLine, size };
  }
  const [first, ...rest] = winnersOf(lines);
  const twoLines = `${first}${TIE_JOIN.trimEnd()}\n${rest.join(TIE_JOIN)}${WINNER_SUFFIX}`;
  if (rest.length === 1 || measure(twoLines, SMALLEST_HEADING) <= maxWidth) {
    return { text: twoLines, size: SMALLEST_HEADING };
  }
  return { text: `${first}\n${OTHERS(rest.length)}${WINNER_SUFFIX}`, size: SMALLEST_HEADING };
}

export function resultCaption(lines: readonly ResultLine[]): string {
  const job = lines[0]?.job;
  return job ? `${FINISHED}${JOB_JOIN}${job}` : FINISHED;
}

export function totalOf(lines: ResultLine[]): number {
  return lines.find((line) => line.entry.mine)?.entry.total ?? 0;
}

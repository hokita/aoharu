import type { Entry } from '@aoharu/life-core';

export const HARNESS_SNOW_BOARD: Entry[] = [
  { name: 'ゆき', score: 2140, at: 1 },
  { name: 'そら', score: 1612, at: 2 },
  { name: 'はると', score: 1205, at: 3 },
  { name: 'みなと', score: 640, at: 4 },
  { name: 'りん', score: 180, at: 5 },
];

export type SheetBoard =
  | { entries: Entry[]; highlight?: { name: string; score: number } }
  | { status: string };

export function rankedBoard(name: string, score: number): SheetBoard {
  const entries = [...HARNESS_SNOW_BOARD, { name, score, at: 6 }]
    .sort((a, b) => b.score - a.score)
    .slice(0, HARNESS_SNOW_BOARD.length);
  return { entries, highlight: { name, score } };
}

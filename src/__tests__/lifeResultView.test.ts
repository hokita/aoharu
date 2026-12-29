import { JOBS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { AWARD_ICONS } from '../ui/life/badges';
import {
  resultCaption,
  resultHeading,
  resultHeadingLayout,
  resultLines,
  totalOf,
} from '../ui/life/panels/resultView';
import { RANK_MEDAL_TINTS } from '../ui/lifeTheme';
import { TYPE } from '../ui/typeScale';
import { player, stateOf } from './support/lifeBuilders';

const seatOf = (index: number) => index + 10;

function rich(name: string, money: number) {
  return { ...player(name), stats: { ...player(name).stats, money } };
}

describe('resultLines', () => {
  it('ranks the players by total, with a rank, a seat and a medal tint per row', () => {
    const lines = resultLines(stateOf(rich('ひろ', 100), rich('さくら', 900)), 0, seatOf);

    expect(lines.map((line) => [line.row, line.entry.rank, line.entry.name, line.seat])).toEqual([
      [0, 1, 'さくら', 11],
      [1, 2, 'ひろ', 10],
    ]);
    expect(lines.map((line) => line.tint)).toEqual([RANK_MEDAL_TINTS[0], RANK_MEDAL_TINTS[1]]);
  });

  it('marks only your own row as mine', () => {
    const lines = resultLines(stateOf(rich('ひろ', 100), rich('さくら', 900)), 0, seatOf);

    expect(lines.map((line) => line.entry.mine)).toEqual([false, true]);
  });

  it('draws the family badges before the award badges', () => {
    const married = { ...rich('さくら', 900), partner: 'married' as const, children: 1 };

    const [first] = resultLines(stateOf(married, rich('ひろ', 100)), null, seatOf);

    const textures = first.entry.badges.map((badge) => badge.texture);

    expect(textures.slice(0, 2)).toEqual(['life-icon-ring', 'life-icon-baby']);
    expect(textures).toContain(AWARD_ICONS.money);
  });

  it('names the partner on the partner badge', () => {
    const dating = { ...rich('さくら', 900), partner: 'dating' as const, partnerName: 'みずき' };

    const [first] = resultLines(stateOf(dating, rich('ひろ', 100)), null, seatOf);

    expect(first.entry.badges[0].label).toBe('みずき');
  });
});

describe('resultLines with a tie', () => {
  const withStats = (name: string, stats: Partial<ReturnType<typeof player>['stats']>) => ({
    ...player(name),
    stats: { ...player(name).stats, ...stats },
  });
  const tiedForFirst = () =>
    stateOf(
      withStats('ひろ', { money: 101, smart: 100, stress: 0 }),
      withStats('さくら', { money: 100, smart: 101, stress: 0 }),
      withStats('ゆう', { money: 0, stress: -1 }),
    );

  it('gives tied players the same rank and skips the places they share', () => {
    const lines = resultLines(tiedForFirst(), 0, seatOf);

    expect(lines[0].entry.total).toBe(lines[1].entry.total);
    expect(lines.map((line) => line.entry.rank)).toEqual([1, 1, 3]);
  });

  it('gives tied players the same medal', () => {
    const lines = resultLines(tiedForFirst(), 0, seatOf);

    expect(lines.map((line) => line.tint)).toEqual([
      RANK_MEDAL_TINTS[0],
      RANK_MEDAL_TINTS[0],
      RANK_MEDAL_TINTS[2],
    ]);
  });
});

describe('resultHeading', () => {
  it('names the winner', () => {
    const lines = resultLines(stateOf(rich('ひろ', 100), rich('さくら', 900)), 0, seatOf);

    expect(resultHeading(lines)).toBe('さくら が 1位');
  });

  it('names every player tied for first', () => {
    const [first, second] = resultLines(stateOf(rich('ひろ', 100), rich('さくら', 900)), 0, seatOf);
    const tied = { ...second, entry: { ...second.entry, total: first.entry.total } };
    const third = { ...second, entry: { ...second.entry, name: 'ゆう', total: -50 } };

    expect(resultHeading([first, tied, third])).toBe('さくら と ひろ が 1位');
  });
});

describe('resultHeadingLayout', () => {
  const LONGEST = 'Ｗ'.repeat(10);
  const HEADING_WIDTH = 372;
  const fullWidth = (text: string, size: number) =>
    Math.max(...text.split('\n').map((line) => line.length)) * size;
  const tiedAt = (total: number, ...names: string[]) => {
    const [line] = resultLines(stateOf(rich('ひろ', 100)), 0, seatOf);
    return names.map((name) => ({ ...line, entry: { ...line.entry, name, total } }));
  };

  it('keeps a short heading on one line at the title size', () => {
    expect(resultHeadingLayout(tiedAt(10, 'ひろ'), fullWidth, HEADING_WIDTH)).toEqual({
      text: 'ひろ が 1位',
      size: TYPE.title,
    });
  });

  it('shrinks the longest single name to the label size, still one line', () => {
    const layout = resultHeadingLayout(tiedAt(10, LONGEST), fullWidth, HEADING_WIDTH);

    expect(layout).toEqual({ text: `${LONGEST} が 1位`, size: TYPE.label });
    expect(fullWidth(layout.text, layout.size)).toBeLessThanOrEqual(HEADING_WIDTH);
  });

  it('breaks a tie of two longest names over two lines', () => {
    const layout = resultHeadingLayout(tiedAt(10, LONGEST, LONGEST), fullWidth, HEADING_WIDTH);

    expect(layout).toEqual({ text: `${LONGEST} と\n${LONGEST} が 1位`, size: TYPE.label });
    expect(fullWidth(layout.text, layout.size)).toBeLessThanOrEqual(HEADING_WIDTH);
  });

  it('names the first of a wider tie and counts the rest', () => {
    const layout = resultHeadingLayout(
      tiedAt(10, LONGEST, LONGEST, LONGEST, LONGEST),
      fullWidth,
      HEADING_WIDTH,
    );

    expect(layout).toEqual({ text: `${LONGEST}\n他3人 が 1位`, size: TYPE.label });
    expect(fullWidth(layout.text, layout.size)).toBeLessThanOrEqual(HEADING_WIDTH);
  });
});

describe('resultCaption', () => {
  it("says the game is over and gives the winner's job", () => {
    const winner = { ...rich('さくら', 900), job: JOBS[0].id };

    const lines = resultLines(stateOf(rich('ひろ', 100), winner), 0, seatOf);

    expect(resultCaption(lines)).toBe(`ゴール · ${JOBS[0].label}`);
  });

  it('says only ゴール when the winner has no job', () => {
    expect(resultCaption(resultLines(stateOf(rich('ひろ', 100)), 0, seatOf))).toBe('ゴール');
  });
});

describe('totalOf', () => {
  it('is your total, or 0 for a spectator', () => {
    const lines = resultLines(stateOf(rich('ひろ', 100), rich('さくら', 900)), 0, seatOf);

    expect(totalOf(lines)).toBe(lines[1].entry.total);
    expect(totalOf(resultLines(stateOf(rich('ひろ', 100)), null, seatOf))).toBe(0);
  });
});

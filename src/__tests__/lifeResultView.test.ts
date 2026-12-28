import { JOBS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { AWARD_ICONS } from '../ui/life/badges';
import { resultCaption, resultHeading, resultLines, totalOf } from '../ui/life/panels/resultView';
import { RANK_MEDAL_TINTS } from '../ui/lifeTheme';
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

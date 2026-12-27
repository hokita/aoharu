import { describe, expect, it } from 'vitest';
import { AWARD_ICONS } from '../ui/life/badges';
import { resultLines, totalOf } from '../ui/life/panels/resultView';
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

describe('totalOf', () => {
  it('is your total, or 0 for a spectator', () => {
    const lines = resultLines(stateOf(rich('ひろ', 100), rich('さくら', 900)), 0, seatOf);

    expect(totalOf(lines)).toBe(lines[1].entry.total);
    expect(totalOf(resultLines(stateOf(rich('ひろ', 100)), null, seatOf))).toBe(0);
  });
});

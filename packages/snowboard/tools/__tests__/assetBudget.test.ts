import { describe, expect, it } from 'vitest';

import { type AssetStats, budgetProblems, RIDER_BUDGET } from '../assetBudget.ts';

const withinBudget: AssetStats = {
  bytes: 900_000,
  triangles: 18_000,
  materials: 3,
  joints: 21,
  textures: [{ name: 'face', width: 512, height: 512 }],
  animations: ['stance_idle'],
};

describe('budgetProblems', () => {
  it('passes an asset inside every limit', () => {
    expect(budgetProblems(withinBudget, RIDER_BUDGET)).toEqual([]);
  });

  it('names each limit an asset breaks', () => {
    const heavy: AssetStats = {
      ...withinBudget,
      bytes: 2_000_000,
      triangles: 25_000,
      materials: 9,
      joints: 50,
      textures: [{ name: 'board', width: 2048, height: 512 }],
    };
    expect(budgetProblems(heavy, RIDER_BUDGET)).toEqual([
      'size 2000000 bytes is over 1500000',
      'triangles 25000 is over 20000',
      'materials 9 is over 6',
      'joints 50 is over 40',
      'texture board is 2048x512, over 1024 on a side',
    ]);
  });

  it('requires the animations the game plays', () => {
    expect(budgetProblems({ ...withinBudget, animations: [] }, RIDER_BUDGET)).toEqual([
      'animation stance_idle is missing',
    ]);
  });
});

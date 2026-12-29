import { describe, expect, it } from 'vitest';

import { type AssetStats, budgetFor, budgetProblems, RIDER_BUDGET } from '../assetBudget.ts';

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

describe('budgetFor', () => {
  it('asks the Meshy rider for the six clips', () => {
    expect(budgetFor('meshy-rider').requiredAnimations).toEqual([
      'stance',
      'carve_left',
      'carve_right',
      'jump',
      'landing',
      'fall',
    ]);
    expect(budgetFor('meshy-rider').maxTriangles).toBe(RIDER_BUDGET.maxTriangles);
  });

  it('keeps the board small and unrigged', () => {
    expect(budgetFor('board')).toMatchObject({
      maxTriangles: 4000,
      maxJoints: 0,
      requiredAnimations: [],
    });
  });

  it('refuses an unknown budget name', () => {
    expect(() => budgetFor('car')).toThrow('budget must be one of rider, meshy-rider, board');
  });
});

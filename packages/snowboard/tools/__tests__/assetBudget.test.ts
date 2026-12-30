import { describe, expect, it } from 'vitest';

import {
  type AssetStats,
  BOARD_BUDGET,
  budgetProblems,
  PROPS_BUDGET,
  RIDER_BUDGET,
} from '../assetBudget.ts';

const CLIPS = ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall'];

const withinBudget: AssetStats = {
  bytes: 900_000,
  triangles: 18_000,
  materials: 2,
  joints: 28,
  textures: [{ name: 'body', width: 1024, height: 1024 }],
  animations: CLIPS,
};

describe('budgetProblems', () => {
  it('passes an asset inside every limit', () => {
    expect(budgetProblems(withinBudget, RIDER_BUDGET)).toEqual([]);
  });

  it('names each limit an asset breaks', () => {
    const heavy: AssetStats = {
      ...withinBudget,
      bytes: 2_000_000,
      triangles: 26_000,
      materials: 9,
      joints: 50,
      textures: [{ name: 'board', width: 2048, height: 512 }],
    };
    expect(budgetProblems(heavy, RIDER_BUDGET)).toEqual([
      'size 2000000 bytes is over 1500000',
      'triangles 26000 is over 25000',
      'materials 9 is over 6',
      'joints 50 is over 40',
      'texture board is 2048x512, over 1024 on a side',
    ]);
  });

  it('requires the six clips the game plays', () => {
    expect(budgetProblems({ ...withinBudget, animations: ['stance'] }, RIDER_BUDGET)).toEqual(
      CLIPS.slice(1).map((clip) => `animation ${clip} is missing`),
    );
  });
});

describe('BOARD_BUDGET', () => {
  it('keeps the board small and unrigged', () => {
    expect(BOARD_BUDGET).toMatchObject({
      maxTriangles: 4000,
      maxJoints: 0,
      requiredAnimations: [],
    });
  });
});

describe('PROPS_BUDGET', () => {
  it('keeps the course props small, static and on a few materials', () => {
    expect(PROPS_BUDGET).toMatchObject({ maxJoints: 0, maxMaterials: 4, requiredAnimations: [] });
    expect(PROPS_BUDGET.maxTriangles).toBeLessThanOrEqual(2400);
  });

  it('allows the 512 px spruce branch texture and nothing larger', () => {
    expect(PROPS_BUDGET.maxTextureSide).toBe(512);
  });
});

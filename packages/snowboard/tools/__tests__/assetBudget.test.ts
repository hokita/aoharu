import { describe, expect, it } from 'vitest';

import {
  type AssetStats,
  BACKDROP_BUDGET,
  BOARD_BUDGET,
  budgetProblems,
  PROPS_BUDGET,
  RIDER_BUDGET,
} from '../assetBudget.ts';

const CLIPS = ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall', 'ready'];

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
      bytes: 5_200_000,
      triangles: 81_000,
      materials: 6,
      joints: 32,
      textures: [{ name: 'board', width: 4096, height: 512 }],
    };
    expect(budgetProblems(heavy, RIDER_BUDGET)).toEqual([
      'size 5200000 bytes is over 5000000',
      'triangles 81000 is over 80000',
      'materials 6 is over 5',
      'joints 32 is over 31',
      'texture board is 4096x512, over 2048 on a side',
    ]);
  });

  const square = (name: string, side: number) => ({ name, width: side, height: side });

  it('lets the head and jacket keep 2048 base colour and normal maps beside 1024 maps', () => {
    const sharp: AssetStats = {
      ...withinBudget,
      textures: [
        square('head_base', 2048),
        square('head_normal', 2048),
        square('jacket_base', 2048),
        square('jacket_normal', 2048),
        square('pants_base', 1024),
      ],
    };
    expect(budgetProblems(sharp, RIDER_BUDGET)).toEqual([]);
  });

  it('holds every texture past the four sharp ones to 1024', () => {
    const fiveSharp: AssetStats = {
      ...withinBudget,
      textures: ['head_base', 'head_normal', 'jacket_base', 'jacket_normal', 'pants_base'].map(
        (name) => square(name, 2048),
      ),
    };
    expect(budgetProblems(fiveSharp, RIDER_BUDGET)).toEqual([
      'texture pants_base is 2048x2048, over 1024 on a side',
    ]);
  });

  it('requires the seven clips the game plays', () => {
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

describe('BACKDROP_BUDGET', () => {
  it('keeps the mountain ranges, drawn once, on one material with no textures', () => {
    expect(BACKDROP_BUDGET).toMatchObject({
      maxJoints: 0,
      maxMaterials: 1,
      maxTextureSide: 0,
      requiredAnimations: [],
    });
    expect(BACKDROP_BUDGET.maxTriangles).toBeLessThanOrEqual(5000);
    expect(BACKDROP_BUDGET.maxBytes).toBeLessThanOrEqual(60_000);
  });
});

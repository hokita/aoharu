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
      bytes: 2_000_000,
      triangles: 41_000,
      materials: 9,
      joints: 50,
      textures: [{ name: 'board', width: 4096, height: 512 }],
    };
    expect(budgetProblems(heavy, RIDER_BUDGET)).toEqual([
      'size 2000000 bytes is over 1500000',
      'triangles 41000 is over 40000',
      'materials 9 is over 6',
      'joints 50 is over 40',
      'texture board is 4096x512, over 2048 on a side',
    ]);
  });

  it('lets the rider keep one sharp 2048 texture for her face beside 1024 maps', () => {
    const sharp: AssetStats = {
      ...withinBudget,
      textures: [
        { name: 'normal', width: 1024, height: 1024 },
        { name: 'base', width: 2048, height: 2048 },
      ],
    };
    expect(budgetProblems(sharp, RIDER_BUDGET)).toEqual([]);
  });

  it('holds every texture but the sharp one to 1024', () => {
    const twoSharp: AssetStats = {
      ...withinBudget,
      textures: [
        { name: 'base', width: 2048, height: 2048 },
        { name: 'normal', width: 2048, height: 2048 },
      ],
    };
    expect(budgetProblems(twoSharp, RIDER_BUDGET)).toEqual([
      'texture normal is 2048x2048, over 1024 on a side',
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

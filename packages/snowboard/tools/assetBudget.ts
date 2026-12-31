export type TextureSize = { name: string; width: number; height: number };

export type AssetStats = {
  bytes: number;
  triangles: number;
  materials: number;
  joints: number;
  textures: TextureSize[];
  animations: string[];
};

export type Budget = {
  maxBytes: number;
  maxTriangles: number;
  maxMaterials: number;
  maxJoints: number;
  maxTextureSide: number;
  sharpTextures: number;
  maxSharpTextureSide: number;
  requiredAnimations: string[];
};

export const RIDER_BUDGET: Budget = {
  maxBytes: 5_000_000,
  maxTriangles: 80_000,
  maxMaterials: 5,
  maxJoints: 31,
  maxTextureSide: 1024,
  sharpTextures: 4,
  maxSharpTextureSide: 2048,
  requiredAnimations: ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall', 'ready'],
};

export const BOARD_BUDGET: Budget = {
  maxBytes: 300_000,
  maxTriangles: 4000,
  maxMaterials: 1,
  maxJoints: 0,
  maxTextureSide: 1024,
  sharpTextures: 0,
  maxSharpTextureSide: 1024,
  requiredAnimations: [],
};

export const PROPS_BUDGET: Budget = {
  maxBytes: 120_000,
  maxTriangles: 2400,
  maxMaterials: 4,
  maxJoints: 0,
  maxTextureSide: 512,
  sharpTextures: 0,
  maxSharpTextureSide: 512,
  requiredAnimations: [],
};

export const BACKDROP_BUDGET: Budget = {
  maxBytes: 60_000,
  maxTriangles: 5000,
  maxMaterials: 1,
  maxJoints: 0,
  maxTextureSide: 0,
  sharpTextures: 0,
  maxSharpTextureSide: 0,
  requiredAnimations: [],
};

export function budgetProblems(stats: AssetStats, budget: Budget): string[] {
  const problems: string[] = [];
  if (stats.bytes > budget.maxBytes) {
    problems.push(`size ${stats.bytes} bytes is over ${budget.maxBytes}`);
  }
  if (stats.triangles > budget.maxTriangles) {
    problems.push(`triangles ${stats.triangles} is over ${budget.maxTriangles}`);
  }
  if (stats.materials > budget.maxMaterials) {
    problems.push(`materials ${stats.materials} is over ${budget.maxMaterials}`);
  }
  if (stats.joints > budget.maxJoints) {
    problems.push(`joints ${stats.joints} is over ${budget.maxJoints}`);
  }
  const largestFirst = [...stats.textures].sort(
    (a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height),
  );
  largestFirst.forEach(({ name, width, height }, rank) => {
    const limit = rank < budget.sharpTextures ? budget.maxSharpTextureSide : budget.maxTextureSide;
    if (Math.max(width, height) > limit) {
      problems.push(`texture ${name} is ${width}x${height}, over ${limit} on a side`);
    }
  });
  for (const name of budget.requiredAnimations) {
    if (!stats.animations.includes(name)) problems.push(`animation ${name} is missing`);
  }
  return problems;
}

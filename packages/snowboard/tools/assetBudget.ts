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
  requiredAnimations: string[];
};

export const RIDER_BUDGET: Budget = {
  maxBytes: 1_500_000,
  maxTriangles: 25_000,
  maxMaterials: 6,
  maxJoints: 40,
  maxTextureSide: 1024,
  requiredAnimations: ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall'],
};

export const BOARD_BUDGET: Budget = {
  maxBytes: 300_000,
  maxTriangles: 4000,
  maxMaterials: 1,
  maxJoints: 0,
  maxTextureSide: 1024,
  requiredAnimations: [],
};

export const PROPS_BUDGET: Budget = {
  maxBytes: 120_000,
  maxTriangles: 2400,
  maxMaterials: 4,
  maxJoints: 0,
  maxTextureSide: 256,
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
  for (const { name, width, height } of stats.textures) {
    if (Math.max(width, height) > budget.maxTextureSide) {
      problems.push(
        `texture ${name} is ${width}x${height}, over ${budget.maxTextureSide} on a side`,
      );
    }
  }
  for (const name of budget.requiredAnimations) {
    if (!stats.animations.includes(name)) problems.push(`animation ${name} is missing`);
  }
  return problems;
}

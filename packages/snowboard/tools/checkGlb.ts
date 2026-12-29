import { readFileSync } from 'node:fs';

import { budgetProblems, RIDER_BUDGET } from './assetBudget.ts';
import { gltfIO } from './assetFiles.ts';
import { documentStats } from './glbStats.ts';

const [path] = process.argv.slice(2);
if (!path) {
  console.error('usage: checkGlb.ts <rider.glb>');
  process.exit(2);
}
const glb = readFileSync(path);
const stats = documentStats(await (await gltfIO()).readBinary(glb), glb.byteLength);
const problems = budgetProblems(stats, RIDER_BUDGET);
for (const problem of problems) console.error(`${path}: ${problem}`);
console.log(
  `${path}: ${stats.bytes} bytes, ${stats.triangles} triangles, ${stats.materials} materials, ${stats.joints} joints, textures ${stats.textures.map((t) => `${t.width}x${t.height}`).join(' ')}`,
);
if (problems.length > 0) process.exit(1);

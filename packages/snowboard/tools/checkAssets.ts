import { readFileSync } from 'node:fs';
import { budgetProblems, RIDER_BUDGET } from './assetBudget.ts';
import { blenderSources, gltfIO, LOCK_FILE, RIDER_GLB } from './assetFiles.ts';
import { type AssetLock, lockProblems, treeHash } from './assetLock.ts';
import { documentStats } from './glbStats.ts';

function parseLock(text: string): AssetLock {
  const value: unknown = JSON.parse(text);
  if (
    typeof value === 'object' &&
    value !== null &&
    'scripts' in value &&
    'glb' in value &&
    typeof value.scripts === 'string' &&
    typeof value.glb === 'string'
  ) {
    return { scripts: value.scripts, glb: value.glb };
  }
  throw new Error(`${LOCK_FILE} needs string fields "scripts" and "glb"`);
}

const glb = readFileSync(RIDER_GLB);
const io = await gltfIO();
const stats = documentStats(await io.readBinary(glb), glb.byteLength);
const problems = [
  ...lockProblems(parseLock(readFileSync(LOCK_FILE, 'utf8')), {
    scripts: treeHash(blenderSources()),
    glb,
  }),
  ...budgetProblems(stats, RIDER_BUDGET),
];
for (const problem of problems) console.error(`rider.glb: ${problem}`);
if (problems.length > 0) process.exit(1);
console.log(
  `rider.glb: ${stats.bytes} bytes, ${stats.triangles} triangles, ${stats.materials} materials, ${stats.joints} joints`,
);

import { readFileSync } from 'node:fs';
import { BOARD_BUDGET, type Budget, budgetProblems, RIDER_BUDGET } from './assetBudget.ts';
import { BOARD_GLB, blenderSources, gltfIO, LOCK_FILE, RIDER_GLB } from './assetFiles.ts';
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

const io = await gltfIO();

async function check(path: string, budget: Budget, extra: string[] = []): Promise<boolean> {
  const glb = readFileSync(path);
  const stats = documentStats(await io.readBinary(glb), glb.byteLength);
  const problems = [...extra, ...budgetProblems(stats, budget)];
  for (const problem of problems) console.error(`${path}: ${problem}`);
  console.log(
    `${path}: ${stats.bytes} bytes, ${stats.triangles} triangles, ${stats.materials} materials, ${stats.joints} joints`,
  );
  return problems.length === 0;
}

const lock = lockProblems(parseLock(readFileSync(LOCK_FILE, 'utf8')), {
  scripts: treeHash(blenderSources()),
  glb: readFileSync(RIDER_GLB),
});
const rider = await check(RIDER_GLB, RIDER_BUDGET, lock);
const board = await check(BOARD_GLB, BOARD_BUDGET);
if (!rider || !board) process.exit(1);

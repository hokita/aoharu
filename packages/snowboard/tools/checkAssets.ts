import { readFileSync } from 'node:fs';
import type { Document } from '@gltf-transform/core';
import {
  BACKDROP_BUDGET,
  BOARD_BUDGET,
  type Budget,
  budgetProblems,
  PROPS_BUDGET,
  RIDER_BUDGET,
} from './assetBudget.ts';
import {
  BACKDROP_GLB,
  BACKDROP_LOCK_FILE,
  BOARD_GLB,
  blenderSources,
  gltfIO,
  LOCK_FILE,
  PALETTE_AREAS_FILE,
  PALETTE_FILE,
  PALETTE_SAMPLES_FILE,
  PROPS_GLB,
  PROPS_LOCK_FILE,
  propSources,
  RIDER_GLB,
} from './assetFiles.ts';
import { type AssetLock, lockProblems, treeHash } from './assetLock.ts';
import { baseColourImages } from './baseColour.ts';
import { documentStats } from './glbStats.ts';
import { areaProblems, parseAreaBaseline, riderAreaShares, VIEW_HEIGHT } from './paletteAreas.ts';
import { paletteProblems, parsePalette, parseSamples, regionMedians } from './paletteCheck.ts';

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
  throw new Error('an asset lock needs string fields "scripts" and "glb"');
}

const io = await gltfIO();

async function paletteCheck(document: Document): Promise<string[]> {
  const palette = parsePalette(readFileSync(PALETTE_FILE, 'utf8'));
  const samples = parseSamples(readFileSync(PALETTE_SAMPLES_FILE, 'utf8'));
  const images = await baseColourImages(document);
  for (const [name, rgb] of Object.entries(regionMedians(images, samples)))
    console.log(
      `${RIDER_GLB}: ${name} base colour median ${rgb.join(',')} for ${palette.regions[name]}`,
    );
  const baseline = parseAreaBaseline(readFileSync(PALETTE_AREAS_FILE, 'utf8'));
  const areas = riderAreaShares(document, images, palette, VIEW_HEIGHT);
  return [...paletteProblems(palette, samples, images), ...areaProblems(areas, baseline)];
}

async function check(
  path: string,
  budget: Budget,
  extra: (document: Document) => Promise<string[]> = async () => [],
): Promise<boolean> {
  const glb = readFileSync(path);
  const document = await io.readBinary(glb);
  const stats = documentStats(document, glb.byteLength);
  const problems = [...(await extra(document)), ...budgetProblems(stats, budget)];
  for (const problem of problems) console.error(`${path}: ${problem}`);
  console.log(
    `${path}: ${stats.bytes} bytes, ${stats.triangles} triangles, ${stats.materials} materials, ${stats.joints} joints`,
  );
  return problems.length === 0;
}

const lock = lockProblems(
  parseLock(readFileSync(LOCK_FILE, 'utf8')),
  { scripts: treeHash(blenderSources()), glb: readFileSync(RIDER_GLB) },
  { scriptsDir: 'blender/scripts', buildCommand: 'meshy:build' },
);
const propsLock = lockProblems(
  parseLock(readFileSync(PROPS_LOCK_FILE, 'utf8')),
  { scripts: treeHash(propSources()), glb: readFileSync(PROPS_GLB) },
  { scriptsDir: 'blender/props/scripts', buildCommand: 'props:build' },
);
const rider = await check(RIDER_GLB, RIDER_BUDGET, async (document) => [
  ...lock,
  ...(await paletteCheck(document)),
]);
const board = await check(BOARD_GLB, BOARD_BUDGET);
const backdropLock = lockProblems(
  parseLock(readFileSync(BACKDROP_LOCK_FILE, 'utf8')),
  { scripts: treeHash(propSources()), glb: readFileSync(BACKDROP_GLB) },
  { scriptsDir: 'blender/props/scripts', buildCommand: 'props:build' },
);
const props = await check(PROPS_GLB, PROPS_BUDGET, async () => propsLock);
const backdrop = await check(BACKDROP_GLB, BACKDROP_BUDGET, async () => backdropLock);
if (!rider || !board || !props || !backdrop) process.exit(1);

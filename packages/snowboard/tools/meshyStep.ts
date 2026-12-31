import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { MESHY_DIR, MESHY_MANIFEST } from './assetFiles.ts';
import { parseStep } from './meshy/args.ts';
import { MeshyError, openMeshy } from './meshy/client.ts';
import { redactKey, requireKey } from './meshy/key.ts';
import {
  emptyManifest,
  type Manifest,
  manifestJson,
  parseManifest,
  spentCredits,
} from './meshy/manifest.ts';
import { BUDGETS, budgetOf } from './meshy/plan.ts';
import { CapError, runStep } from './meshy/step.ts';

const STOPPED = 2;

if (process.env.CI) {
  console.error('meshy:step spends Meshy credits and never runs in CI');
  process.exit(1);
}

function keyOrExit(): string {
  try {
    return requireKey(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const key = keyOrExit();
const meshy = openMeshy(
  key,
  (url, init) => fetch(url, init),
  (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000)),
);

async function readManifest() {
  if (!existsSync(MESHY_MANIFEST)) return emptyManifest();
  return parseManifest(JSON.parse(await readFile(MESHY_MANIFEST, 'utf8')));
}

try {
  const arg = process.argv[2] ?? '';
  if (arg === 'balance') {
    console.log(`balance ${await meshy.balance()} credits`);
    process.exit(0);
  }
  const step = parseStep(arg);
  const before = await readManifest();
  const save = (manifest: Manifest) => writeFile(MESHY_MANIFEST, manifestJson(manifest, key));
  const after = await runStep(step, {
    meshy,
    manifest: before,
    now: () => new Date(),
    log: (line) => console.log(line),
    save,
    files: {
      readCrop: async (name) =>
        new Uint8Array(await readFile(join(MESHY_DIR, 'crops', `${name}.png`))),
      readModel: async (path) => new Uint8Array(await readFile(join(MESHY_DIR, path))),
      write: async (path, bytes) => {
        const target = join(MESHY_DIR, path);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, bytes);
      },
    },
  });
  await save(after);
  const call = after.calls.at(-1);
  const budget = budgetOf(call?.step ?? '');
  const spent = spentCredits(after, budget);
  console.log(
    `${arg}: ${call?.consumedCredits} credits, balance ${call?.balanceBefore} -> ${call?.balanceAfter}, ${budget} running total ${spent} of ${BUDGETS[budget]}`,
  );
} catch (error) {
  const message = redactKey(error instanceof Error ? error.message : String(error), key);
  const stop = error instanceof CapError || (error instanceof MeshyError && error.stop);
  console.error(stop ? `stopped, not retrying: ${message}` : message);
  process.exit(stop ? STOPPED : 1);
}

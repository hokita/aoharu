import { readFileSync, writeFileSync } from 'node:fs';

import {
  BACKDROP_GLB,
  BACKDROP_LOCK_FILE,
  PROPS_GLB,
  PROPS_LOCK_FILE,
  propSources,
} from './assetFiles.ts';
import { sha256, treeHash } from './assetLock.ts';

for (const [glb, lockFile] of [
  [PROPS_GLB, PROPS_LOCK_FILE],
  [BACKDROP_GLB, BACKDROP_LOCK_FILE],
] as const) {
  const lock = { scripts: treeHash(propSources()), glb: sha256(readFileSync(glb)) };
  writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
}

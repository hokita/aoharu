import { readFileSync, writeFileSync } from 'node:fs';

import { PROPS_GLB, PROPS_LOCK_FILE, propSources } from './assetFiles.ts';
import { sha256, treeHash } from './assetLock.ts';

const lock = { scripts: treeHash(propSources()), glb: sha256(readFileSync(PROPS_GLB)) };
writeFileSync(PROPS_LOCK_FILE, `${JSON.stringify(lock, null, 2)}\n`);

import { readFileSync, writeFileSync } from 'node:fs';

import { blenderSources, LOCK_FILE, RIDER_GLB } from './assetFiles.ts';
import { sha256, treeHash } from './assetLock.ts';

const lock = { scripts: treeHash(blenderSources()), glb: sha256(readFileSync(RIDER_GLB)) };
writeFileSync(LOCK_FILE, `${JSON.stringify(lock, null, 2)}\n`);

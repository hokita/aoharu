import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { gltfIO, MESHY_DIR } from './assetFiles.ts';
import { stripClip } from './clipSource.ts';

const raw = join(MESHY_DIR, 'raw', 'v2');
const source = join(MESHY_DIR, 'source');
await mkdir(join(source, 'clips'), { recursive: true });
await copyFile(join(raw, 'character.rigged.glb'), join(source, 'character.rigged.glb'));

const io = await gltfIO();
for (const name of await readdir(join(raw, 'clips'))) {
  const document = await io.read(join(raw, 'clips', name));
  await stripClip(document);
  await io.write(join(source, 'clips', name), document);
}

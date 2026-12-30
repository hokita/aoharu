import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { gltfIO, MESHY_DIR } from './assetFiles.ts';
import { stripClip } from './clipSource.ts';

const raw = join(MESHY_DIR, 'raw');
const source = join(MESHY_DIR, 'source');
await mkdir(join(source, 'clips'), { recursive: true });
for (const name of ['character.rigged.glb', 'board.glb', 'head.glb'])
  await copyFile(join(raw, name), join(source, name));

const io = await gltfIO();
for (const name of await readdir(join(raw, 'clips'))) {
  const document = await io.read(join(raw, 'clips', name));
  await stripClip(document);
  await io.write(join(source, 'clips', name), document);
}

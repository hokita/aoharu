import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

import type { SourceFile } from './assetLock.ts';

export const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));
export const BLENDER_DIR = join(PACKAGE_DIR, 'blender');
export const RIDER_GLB = join(PACKAGE_DIR, 'public/models/rider.glb');
export const LOCK_FILE = join(BLENDER_DIR, 'assets.lock.json');
export const GENERATED_DIR = join(BLENDER_DIR, 'generated');
export const TRELLIS_INPUT = join(BLENDER_DIR, 'out/reference/front.png');
export const TRELLIS_GLB = join(GENERATED_DIR, 'rider.trellis.glb');
export const TRELLIS_RECORD = join(GENERATED_DIR, 'rider.trellis.json');
export const MESHY_DIR = join(BLENDER_DIR, 'meshy');
export const MESHY_MANIFEST = join(MESHY_DIR, 'manifest.json');

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__pycache__' ? [] : walk(path);
    return entry.name.endsWith('.py') ? [path] : [];
  });
}

export function blenderSources(): SourceFile[] {
  const files = [join(BLENDER_DIR, 'VERSION'), ...walk(join(BLENDER_DIR, 'scripts'))];
  return files.map((path) => ({
    path: relative(BLENDER_DIR, path),
    content: readFileSync(path),
  }));
}

export async function gltfIO(): Promise<NodeIO> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
}

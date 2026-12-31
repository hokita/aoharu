import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

import type { SourceFile } from './assetLock.ts';

export const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));
export const BLENDER_DIR = join(PACKAGE_DIR, 'blender');
export const RIDER_GLB = join(PACKAGE_DIR, 'public/models/meshy/rider.glb');
export const BOARD_GLB = join(PACKAGE_DIR, 'public/models/meshy/board.glb');
export const LOCK_FILE = join(BLENDER_DIR, 'assets.lock.json');
export const PROPS_GLB = join(PACKAGE_DIR, 'public/models/props.glb');
export const PROPS_LOCK_FILE = join(BLENDER_DIR, 'props.lock.json');
export const BACKDROP_GLB = join(PACKAGE_DIR, 'public/models/backdrop.glb');
export const BACKDROP_LOCK_FILE = join(BLENDER_DIR, 'backdrop.lock.json');
const PROPS_SCRIPTS = join(BLENDER_DIR, 'props/scripts');
export const MESHY_DIR = join(BLENDER_DIR, 'meshy');
export const MESHY_MANIFEST = join(MESHY_DIR, 'manifest.json');
export const PALETTE_FILE = join(BLENDER_DIR, 'scripts', 'palette.json');
export const PALETTE_SAMPLES_FILE = join(MESHY_DIR, 'palette.samples.json');
export const PALETTE_AREAS_FILE = join(MESHY_DIR, 'palette.areas.json');

function walk(dir: string, extensions: readonly string[]): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__pycache__' ? [] : walk(path, extensions);
    return extensions.some((extension) => entry.name.endsWith(extension)) ? [path] : [];
  });
}

function sources(scriptsDir: string, extensions: readonly string[]): SourceFile[] {
  const files = [join(BLENDER_DIR, 'VERSION'), ...walk(scriptsDir, extensions)];
  return files.map((path) => ({
    path: relative(BLENDER_DIR, path),
    content: readFileSync(path),
  }));
}

export function blenderSources(): SourceFile[] {
  return sources(join(BLENDER_DIR, 'scripts'), ['.py']);
}

export function propSources(): SourceFile[] {
  return sources(PROPS_SCRIPTS, ['.py', '.json']);
}

export async function gltfIO(): Promise<NodeIO> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
}

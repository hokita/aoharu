import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { type SourceFile, sha256 } from './assetLock.ts';

const VERSION_LENGTH = 12;

export function modelVersions(files: SourceFile[]): Record<string, string> {
  return Object.fromEntries(
    files.map((file) => [file.path, sha256(file.content).slice(0, VERSION_LENGTH)]),
  );
}

function glbFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return glbFiles(path);
    return entry.name.endsWith('.glb') ? [path] : [];
  });
}

export function publicModels(publicDir: string): SourceFile[] {
  return glbFiles(join(publicDir, 'models')).map((path) => ({
    path: relative(publicDir, path),
    content: readFileSync(path),
  }));
}

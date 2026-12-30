import { createHash } from 'node:crypto';

export type SourceFile = { path: string; content: Buffer };
export type AssetLock = { scripts: string; glb: string };

export function sha256(content: Buffer | string): string {
  return createHash('sha256').update(content).digest('hex');
}

export function treeHash(files: SourceFile[]): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    hash.update(`${file.path}\0${sha256(file.content)}\n`);
  }
  return hash.digest('hex');
}

export type LockSource = { scriptsDir: string; buildCommand: string };

export function lockProblems(
  lock: AssetLock,
  actual: { scripts: string; glb: Buffer },
  source: LockSource,
): string[] {
  const rebuild = `run pnpm ${source.buildCommand}`;
  if (lock.scripts !== actual.scripts) {
    return [`${source.scriptsDir} changed since the GLB was built: ${rebuild}`];
  }
  if (lock.glb !== sha256(actual.glb)) {
    return [`the GLB is not the one ${source.buildCommand} wrote: ${rebuild}`];
  }
  return [];
}

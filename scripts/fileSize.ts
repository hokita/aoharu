import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.py'];

export interface Oversize {
  path: string;
  lines: number;
}

function lineCount(text: string): number {
  if (text.length === 0) return 0;
  const breaks = text.split('\n').length - 1;
  return text.endsWith('\n') ? breaks : breaks + 1;
}

export function overLimit(paths: string[], max: number): Oversize[] {
  return paths
    .map((path) => ({ path, lines: lineCount(readFileSync(path, 'utf8')) }))
    .filter((file) => file.lines > max)
    .sort((a, b) => b.lines - a.lines);
}

export function sourceFiles(folders: string[]): string[] {
  return folders.flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter(
        (path) =>
          SOURCE_EXTENSIONS.some((extension) => path.endsWith(extension)) &&
          !path.split('/').includes('node_modules'),
      )
      .sort()
      .map((path) => join(folder, path)),
  );
}

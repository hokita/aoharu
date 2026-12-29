import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export interface Chunk {
  name: string;
  code: string;
  gzipBytes: number;
}

export interface ChunkCheck {
  problems: string[];
  report: string[];
}

const THREE_MARKER = 'THREE.WebGLRenderer';

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;

export function eagerChunks(html: string): string[] {
  return [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)].map((match) => match[1]);
}

export function readChunks(distDir: string): Chunk[] {
  const assets = join(distDir, 'assets');
  return readdirSync(assets)
    .filter((name) => name.endsWith('.js'))
    .sort()
    .map((name) => {
      const code = readFileSync(join(assets, name), 'utf8');
      return { name, code, gzipBytes: gzipSync(code, { level: 9 }).length };
    });
}

export function checkChunks(chunks: Chunk[], eager: string[], limitBytes: number): ChunkCheck {
  const withThree = chunks.filter((chunk) => chunk.code.includes(THREE_MARKER));
  const leaked = withThree.filter((chunk) => eager.includes(chunk.name));
  const lazy = withThree.filter((chunk) => !eager.includes(chunk.name));
  const limit = `${limitBytes / 1024} kB`;
  const problems = [
    ...leaked.map((chunk) => `${chunk.name} loads up front and contains three`),
    ...lazy
      .filter((chunk) => chunk.gzipBytes > limitBytes)
      .map((chunk) => `${chunk.name}: ${kb(chunk.gzipBytes)} gzip is over the ${limit} limit`),
  ];
  const sizes = lazy.map((chunk) => `${chunk.name}: ${kb(chunk.gzipBytes)} gzip (limit ${limit})`);
  const report = [
    leaked.length === 0 ? 'main: no three' : 'main: contains three',
    ...(sizes.length > 0 ? sizes : ['snow chunk: not built (nothing imports the slope view yet)']),
  ];
  return { problems, report };
}

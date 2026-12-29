import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkChunks, eagerChunks, readChunks } from '../chunks.ts';

const THREE_CODE = 'console.error("THREE.WebGLRenderer: Context Lost.")';
const LIMIT = 200 * 1024;

function dist(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'chunks-'));
  mkdirSync(join(root, 'assets'));
  for (const [path, content] of Object.entries(files)) writeFileSync(join(root, path), content);
  return root;
}

describe('eagerChunks', () => {
  it('lists the scripts and preloads an HTML page loads up front', () => {
    const html =
      '<script type="module" crossorigin src="/assets/main-A1.js"></script>' +
      '<link rel="modulepreload" crossorigin href="/assets/firebase-B2.js">';
    expect(eagerChunks(html)).toEqual(['main-A1.js', 'firebase-B2.js']);
  });
});

describe('readChunks', () => {
  it('reads every script in assets with its gzip size', () => {
    const root = dist({ 'assets/main-A1.js': 'x'.repeat(1000), 'assets/app.css': 'a{}' });
    const [chunk, ...rest] = readChunks(root);
    expect(rest).toEqual([]);
    expect(chunk.name).toBe('main-A1.js');
    expect(chunk.gzipBytes).toBeGreaterThan(0);
    expect(chunk.gzipBytes).toBeLessThan(1000);
  });
});

describe('checkChunks', () => {
  const main = { name: 'main-A1.js', code: 'phaser', gzipBytes: 500_000 };
  const snow = { name: 'slopeView-C3.js', code: THREE_CODE, gzipBytes: 150_000 };

  it('passes when three lives only in a lazy chunk under the limit', () => {
    const result = checkChunks([main, snow], ['main-A1.js'], LIMIT);
    expect(result.problems).toEqual([]);
    expect(result.report).toEqual([
      'main: no three',
      'slopeView-C3.js: 146.5 kB gzip (limit 200 kB)',
    ]);
  });

  it('fails when three reaches a chunk the page loads up front', () => {
    const leaked = { ...main, code: `phaser;${THREE_CODE}` };
    expect(checkChunks([leaked, snow], ['main-A1.js'], LIMIT).problems).toEqual([
      'main-A1.js loads up front and contains three',
    ]);
  });

  it('fails when the snow chunk grows past the limit', () => {
    const big = { ...snow, gzipBytes: LIMIT + 1 };
    expect(checkChunks([main, big], ['main-A1.js'], LIMIT).problems).toEqual([
      'slopeView-C3.js: 200.0 kB gzip is over the 200 kB limit',
    ]);
  });

  it('fails when no lazy chunk holds three, so the snow chunk went missing', () => {
    expect(checkChunks([main], ['main-A1.js'], LIMIT).problems).toEqual([
      'no lazy chunk contains three: the snow chunk is missing',
    ]);
  });
});

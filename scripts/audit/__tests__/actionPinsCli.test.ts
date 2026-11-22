import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const cli = join(import.meta.dirname, '..', 'action-pins.ts');

function run(args: string[]) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
}

describe('action-pins CLI', () => {
  it('fails with a message when given no files', () => {
    const result = run([]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('no workflow files');
  });

  it('exits 1 and prints file:line ref for an offender', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'pins-')), 'w.yml');
    writeFileSync(file, 'steps:\n  - uses: o/r@v1\n');
    const result = run([file]);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe(`${file}:2 o/r@v1\n`);
  });

  it('exits 0 when every file is pinned', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'pins-')), 'w.yml');
    writeFileSync(file, `steps:\n  - uses: o/r@${'a'.repeat(40)}\n`);
    expect(run([file]).status).toBe(0);
  });
});

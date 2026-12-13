import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const cli = join(import.meta.dirname, '..', 'runtime-check.ts');

function fixture(releases: unknown, tags: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'runtime-'));
  const index = join(dir, 'index.json');
  const tagsFile = join(dir, 'tags.txt');
  writeFileSync(index, JSON.stringify(releases));
  writeFileSync(tagsFile, `${tags.join('\n')}\n`);
  return { dir, index, tagsFile };
}

function run(args: string[], summary?: string) {
  const env = { ...process.env };
  delete env.GITHUB_STEP_SUMMARY;
  if (summary) env.GITHUB_STEP_SUMMARY = summary;
  return spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env });
}

const sha = (n: number) => `sha256:${String(n).padStart(64, '0')}`;

const releases = [
  { version: 'v24.22.3', security: true, date: 'x' },
  { version: 'v24.22.1', security: false, date: 'x' },
];

describe('runtime-check CLI', () => {
  it('exits non-zero with usage when arguments are missing', () => {
    const result = run(['v24.22.1']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('usage');
  });

  it('exits non-zero when a file cannot be read', () => {
    const result = run(['v24.22.1', '/nonexistent/index.json', '/nonexistent/t']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('runtime-check');
  });

  it('exits non-zero on an empty production', () => {
    const f = fixture(releases, []);
    expect(run(['', f.index, f.tagsFile]).status).toBe(2);
  });

  it('warns with exit 0 and writes the summary', () => {
    const f = fixture(releases, [
      `nodejs24_20261118_24_22_1_RC00\t${sha(1)}`,
      `latest\t${sha(1)}`,
      `public-image-current\t${sha(1)}`,
    ]);
    const summary = join(f.dir, 'summary.md');
    const result = run(['v24.22.1', f.index, f.tagsFile], summary);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('::warning::Node v24.22.3 is a security release');
    expect(readFileSync(summary, 'utf8')).toContain('v24.22.3');
  });

  it('fails with exit 1 and ::error:: when public-image-current has the target', () => {
    const f = fixture(releases, [
      `nodejs24_20261120_24_22_3_RC00\t${sha(2)}`,
      `public-image-current\t${sha(2)}`,
    ]);
    const result = run(['v24.22.1', f.index, f.tagsFile]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('::error::public-image-current is nodejs24');
    expect(result.stdout).toContain('rebuild_submit_score=true');
  });

  it('exits 0 quietly when ok', () => {
    const f = fixture(releases, [
      `nodejs24_20261120_24_22_3_RC00\t${sha(2)}`,
      `public-image-current\t${sha(2)}`,
    ]);
    const result = run(['v24.22.3', f.index, f.tagsFile]);
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain('::');
  });

  it('exits 2 when public-image-current is missing', () => {
    const f = fixture(releases, [`latest\t${sha(1)}`]);
    const result = run(['v24.22.1', f.index, f.tagsFile]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('no public-image-current tag');
  });

  it('exits 2 when production is missing from index.json', () => {
    const f = fixture(releases, [
      `nodejs24_20261118_24_22_1_RC00\t${sha(1)}`,
      `public-image-current\t${sha(1)}`,
    ]);
    const result = run(['v24.22.0', f.index, f.tagsFile]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('index.json has no entry for v24.22.0');
  });
});

const repositoryCli = join(import.meta.dirname, '..', 'runtime-repository.ts');

function runRepository(args: string[]) {
  return spawnSync(process.execPath, [repositoryCli, ...args], { encoding: 'utf8' });
}

describe('runtime-repository CLI', () => {
  it('prints the Google runtime repository for the production major', () => {
    const result = runRepository(['v26.13.1']);
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      'asia-northeast1-docker.pkg.dev/serverless-runtimes/google-24-full/scratch/nodejs26\n',
    );
  });

  it('exits 2 with usage when the version is missing', () => {
    const result = runRepository([]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('usage');
  });

  it('exits 2 on an unparseable version', () => {
    const result = runRepository(['garbage']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('runtime-repository: unparseable production version: garbage');
  });
});

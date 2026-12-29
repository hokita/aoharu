import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { overLimit, sourceFiles } from '../fileSize.ts';

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'file-size-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const linesOf = (count: number) => 'x\n'.repeat(count);

describe('overLimit', () => {
  it('reports a 401-line file and not a 400-line one', () => {
    const root = fixture({ 'long.ts': linesOf(401), 'fits.ts': linesOf(400) });

    expect(overLimit([join(root, 'long.ts'), join(root, 'fits.ts')], 400)).toEqual([
      { path: join(root, 'long.ts'), lines: 401 },
    ]);
  });

  it('counts a last line that has no newline', () => {
    const root = fixture({ 'open.ts': `${linesOf(400)}x` });

    expect(overLimit([join(root, 'open.ts')], 400)).toEqual([
      { path: join(root, 'open.ts'), lines: 401 },
    ]);
  });

  it('lists the longest file first', () => {
    const root = fixture({ 'a.ts': linesOf(402), 'b.ts': linesOf(405) });

    expect(overLimit([join(root, 'a.ts'), join(root, 'b.ts')], 400).map((f) => f.lines)).toEqual([
      405, 402,
    ]);
  });
});

describe('sourceFiles', () => {
  it('walks folders for TypeScript files, skipping node_modules', () => {
    const root = fixture({
      'src/a.ts': '',
      'src/deep/b.ts': '',
      'src/readme.md': '',
      'src/node_modules/dep/c.ts': '',
    });

    expect(sourceFiles([join(root, 'src')])).toEqual([
      join(root, 'src/a.ts'),
      join(root, 'src/deep/b.ts'),
    ]);
  });

  it('includes React components and Blender Python scripts', () => {
    const root = fixture({ 'src/View.tsx': '', 'src/build.py': '', 'src/build.pyc': '' });

    expect(sourceFiles([join(root, 'src')])).toEqual([
      join(root, 'src/View.tsx'),
      join(root, 'src/build.py'),
    ]);
  });
});

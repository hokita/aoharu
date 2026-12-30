import { describe, expect, it } from 'vitest';

import { lockProblems, sha256, treeHash } from '../assetLock.ts';

describe('treeHash', () => {
  it('does not depend on the order files are listed in', () => {
    const a = { path: 'a.py', content: Buffer.from('one') };
    const b = { path: 'b.py', content: Buffer.from('two') };
    expect(treeHash([a, b])).toBe(treeHash([b, a]));
  });

  it('changes when a file is renamed, even with the same bytes', () => {
    const content = Buffer.from('same');
    expect(treeHash([{ path: 'a.py', content }])).not.toBe(treeHash([{ path: 'b.py', content }]));
  });
});

describe('lockProblems', () => {
  const glb = Buffer.from('glb bytes');
  const lock = { scripts: 'abc', glb: sha256(glb) };
  const props = { scriptsDir: 'blender/props/scripts', buildCommand: 'props:build' };

  it('accepts a GLB built from the locked scripts', () => {
    expect(lockProblems(lock, { scripts: 'abc', glb }, props)).toEqual([]);
  });

  it('asks for a rebuild when the scripts changed', () => {
    expect(lockProblems(lock, { scripts: 'def', glb }, props)).toEqual([
      'blender/props/scripts changed since the GLB was built: run pnpm props:build',
    ]);
  });

  it('refuses a GLB that is not the one the lock records', () => {
    expect(lockProblems(lock, { scripts: 'abc', glb: Buffer.from('edited') }, props)).toEqual([
      'the GLB is not the one props:build wrote: run pnpm props:build',
    ]);
  });
});

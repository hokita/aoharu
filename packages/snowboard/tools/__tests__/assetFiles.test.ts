import { describe, expect, it } from 'vitest';

import { blenderSources, propSources } from '../assetFiles.ts';

const paths = (files: { path: string }[]) => files.map((file) => file.path);

describe('propSources', () => {
  it('hashes the kicker shape the game also reads, with the prop scripts', () => {
    expect(paths(propSources())).toContain('props/scripts/kicker.json');
    expect(paths(propSources())).toContain('props/scripts/props/kicker.py');
  });
});

describe('blenderSources', () => {
  it('keeps hashing only the rider scripts and the pinned version', () => {
    const rider = paths(blenderSources());
    expect(rider).toContain('VERSION');
    expect(rider.every((path) => path === 'VERSION' || path.endsWith('.py'))).toBe(true);
  });
});

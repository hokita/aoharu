import { describe, expect, it } from 'vitest';

import { modelVersions } from '../modelVersions.ts';

const file = (path: string, content: string) => ({ path, content: Buffer.from(content) });

describe('modelVersions', () => {
  it('gives each model a short version taken from its bytes', () => {
    const versions = modelVersions([file('models/meshy/rider.glb', 'rider')]);
    expect(versions['models/meshy/rider.glb']).toMatch(/^[0-9a-f]{12}$/);
  });

  it('changes a version only when that model changes', () => {
    const before = modelVersions([file('models/a.glb', 'one'), file('models/b.glb', 'two')]);
    const after = modelVersions([file('models/a.glb', 'one'), file('models/b.glb', 'three')]);
    expect(after['models/a.glb']).toBe(before['models/a.glb']);
    expect(after['models/b.glb']).not.toBe(before['models/b.glb']);
  });
});

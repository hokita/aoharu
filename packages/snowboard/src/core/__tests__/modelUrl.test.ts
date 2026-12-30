import { describe, expect, it } from 'vitest';

import { modelUrl } from '../modelUrl.ts';

const versions = { 'models/meshy/rider.glb': '0123456789ab' };

describe('modelUrl', () => {
  it('names the model version so a rebuilt model is never served from cache', () => {
    expect(modelUrl('/snowboard/', 'models/meshy/rider.glb', versions)).toBe(
      '/snowboard/models/meshy/rider.glb?v=0123456789ab',
    );
  });

  it('refuses a model the build did not version', () => {
    expect(() => modelUrl('/snowboard/', 'models/meshy/missing.glb', versions)).toThrow(
      'models/meshy/missing.glb',
    );
  });
});

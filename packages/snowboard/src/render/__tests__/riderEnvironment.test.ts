import { Mesh, MeshStandardMaterial, Object3D, Texture } from 'three';
import { describe, expect, it } from 'vitest';

import { SKY } from '../../core/sky.ts';
import {
  applyRiderEnvironment,
  environmentFragment,
  RIDER_ENVIRONMENT,
} from '../riderEnvironment.ts';

function riderWith(...materials: MeshStandardMaterial[]): Object3D {
  const root = new Object3D();
  for (const material of materials) root.add(new Mesh(undefined, material));
  return root;
}

describe('applyRiderEnvironment', () => {
  it('lights every rider material from the environment map at the rider intensity', () => {
    const jacket = new MeshStandardMaterial();
    const skin = new MeshStandardMaterial();
    const sky = new Texture();
    applyRiderEnvironment(riderWith(jacket, skin), sky);
    for (const material of [jacket, skin]) {
      expect(material.envMap).toBe(sky);
      expect(material.envMapIntensity).toBe(RIDER_ENVIRONMENT.intensity);
    }
  });

  it('recompiles a material only when its environment map changes', () => {
    const jacket = new MeshStandardMaterial();
    const sky = new Texture();
    const root = riderWith(jacket);
    applyRiderEnvironment(root, sky);
    const version = jacket.version;
    applyRiderEnvironment(root, sky);
    expect(jacket.version).toBe(version);
  });
});

describe('environmentFragment', () => {
  it('fades from snow below the horizon to the game sky above it', () => {
    const fragment = environmentFragment();
    expect(fragment).toContain('uniform vec3 zenith;');
    expect(fragment).toContain('uniform vec3 horizon;');
    expect(fragment).toContain('uniform vec3 snow;');
  });

  it('uses the game sky colours so the rider picks up the scene it rides through', () => {
    expect(RIDER_ENVIRONMENT.zenith).toBe(SKY.zenith);
    expect(RIDER_ENVIRONMENT.horizon).toBe(SKY.horizon);
  });
});

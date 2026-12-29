import { BoxGeometry, DataTexture, Mesh, MeshLambertMaterial, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { materialSwitch } from '../snow3d/materials';

function standardOf(mesh: Mesh): MeshStandardMaterial {
  if (!(mesh.material instanceof MeshStandardMaterial)) throw new Error('mesh is not on Standard');
  return mesh.material;
}

describe('materialSwitch', () => {
  const textured = () =>
    new Mesh(new BoxGeometry(), new MeshLambertMaterial({ map: new DataTexture() }));
  const coloured = () =>
    new Mesh(new BoxGeometry(), new MeshLambertMaterial({ vertexColors: true, flatShading: true }));

  it('puts each mesh on a Standard twin with the same map, colours and shading', () => {
    const [ground, rock] = [textured(), coloured()];
    const groundMap = ground.material.map;
    materialSwitch([ground, rock]).use(true);
    const rockTwin = standardOf(rock);
    expect(standardOf(ground).map).toBe(groundMap);
    expect([rockTwin.vertexColors, rockTwin.flatShading, rockTwin.metalness]).toEqual([
      true,
      true,
      0,
    ]);
  });

  it('switches back and forth between the same two materials', () => {
    const mesh = coloured();
    const lambert = mesh.material;
    const swap = materialSwitch([mesh]);
    swap.use(true);
    const standard = mesh.material;
    swap.use(false);
    expect(mesh.material).toBe(lambert);
    swap.use(true);
    expect(mesh.material).toBe(standard);
  });
});

describe('materialSwitch setup and disposal', () => {
  it('refuses a mesh that has no Lambert material to pair', () => {
    const basic = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
    expect(() => materialSwitch([basic])).toThrow();
  });

  it('frees the twin that is not on the mesh, leaving the one on it to the scene', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshLambertMaterial());
    const lambert = mesh.material;
    const swap = materialSwitch([mesh]);
    swap.use(true);
    let freed = false;
    lambert.addEventListener('dispose', () => {
      freed = true;
    });
    swap.dispose();
    expect(freed).toBe(true);
  });
});

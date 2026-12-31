import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import { describe, expect, it } from 'vitest';

import { propParts } from '../propParts.ts';

describe('propParts', () => {
  it('bakes each mesh under the named node into its geometry, keeping its material', () => {
    const root = new Group();
    const net = new Group();
    net.name = 'net';
    net.position.set(0, 2, 0);
    net.scale.setScalar(2);
    const post = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    const netting = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    net.add(post, netting);
    root.add(net);

    const parts = propParts(root, 'net');

    expect(parts.map((p) => p.material)).toEqual([post.material, netting.material]);
    parts[0]?.geometry.computeBoundingBox();
    expect(parts[0]?.geometry.boundingBox?.min.toArray()).toEqual([-1, 1, -1]);
    expect(post.geometry.boundingBox).toBeNull();
  });

  it('bakes quantized positions without clamping them to the int16 range', () => {
    const root = new Group();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Int16Array([0, 32767, 0]), 3, true));
    const spruce = new Mesh(geometry, new MeshBasicMaterial());
    spruce.name = 'spruce';
    spruce.scale.setScalar(3.45);
    root.add(spruce);

    const position = propParts(root, 'spruce')[0]?.geometry.getAttribute('position');

    expect(position?.getY(0)).toBeCloseTo(3.45);
  });

  it('cuts the holes of blended materials at half alpha so their shadows keep them', () => {
    const root = new Group();
    const net = new Group();
    net.name = 'net';
    const blended = new MeshBasicMaterial({ transparent: true });
    const solid = new MeshBasicMaterial();
    net.add(new Mesh(new BoxGeometry(), solid), new Mesh(new BoxGeometry(), blended));
    root.add(net);

    const [post, netting] = propParts(root, 'net');

    expect(post?.material).toBe(solid);
    expect(netting?.material).toMatchObject({ transparent: true, alphaTest: 0.5 });
    expect(blended.alphaTest).toBe(0);
  });

  it('draws cut-out netting in one pass, so three does not flip its side and rebuild its program twice a frame', () => {
    const root = new Group();
    const net = new Group();
    net.name = 'net';
    net.add(
      new Mesh(new BoxGeometry(), new MeshBasicMaterial({ transparent: true, side: DoubleSide })),
    );
    root.add(net);

    const [netting] = propParts(root, 'net');

    expect(netting?.material).toMatchObject({ side: DoubleSide, forceSinglePass: true });
  });

  it('names the missing node', () => {
    expect(() => propParts(new Group(), 'spruce')).toThrow('spruce');
  });
});

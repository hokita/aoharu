import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  MeshToonMaterial,
  NearestFilter,
  Texture,
} from 'three';
import { describe, expect, it } from 'vitest';

import { outlineMaterial, toonFrom, toonify } from '../toon.ts';

describe('toonFrom', () => {
  it('keeps the colour and texture and adds the stepped gradient', () => {
    const map = new Texture();
    const standard = new MeshStandardMaterial({ color: new Color('#6f93ae'), map });
    const toon = toonFrom(standard);
    expect(toon).toBeInstanceOf(MeshToonMaterial);
    expect(toon.color.getHexString()).toBe('6f93ae');
    expect(toon.map).toBe(map);
    expect(toon.gradientMap?.magFilter).toBe(NearestFilter);
  });
});

describe('toonify', () => {
  it('replaces every standard material in a model, sharing one toon per source', () => {
    const shared = new MeshStandardMaterial();
    const root = new Mesh(new BoxGeometry(), shared);
    root.add(new Mesh(new BoxGeometry(), shared));
    toonify(root);
    const [first, second] = [root, root.children[0]].map((m) => (m as Mesh).material);
    expect(first).toBeInstanceOf(MeshToonMaterial);
    expect(second).toBe(first);
  });
});

describe('outlineMaterial', () => {
  it('draws back faces only, in the outline colour', () => {
    const material = outlineMaterial(0.004);
    expect(material.side).toBe(BackSide);
    expect(material.color.getHexString()).toBe('1b2230');
  });
});

import { Color, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { HORIZON, SKY_TOP, SNOW_BELOW, skyDome, skyTint } from '../snow3d/environment';

describe('skyTint', () => {
  it('runs from the sky overhead through the horizon to snow underfoot', () => {
    expect(skyTint(1).getHex()).toBe(SKY_TOP);
    expect(skyTint(0).getHex()).toBe(HORIZON);
    expect(skyTint(-1).getHex()).toBe(SNOW_BELOW);
  });

  it('stays the horizon colour just below the horizon line, so the snow meets a pale sky', () => {
    expect(skyTint(-0.05).getHex()).toBe(
      new Color(HORIZON).lerp(new Color(SNOW_BELOW), 0.05).getHex(),
    );
  });
});

describe('skyDome', () => {
  it('is an unlit inside-out sphere painted with the sky tint', () => {
    const dome = skyDome();
    expect(dome).toBeInstanceOf(Mesh);
    expect(dome.material).toBeInstanceOf(MeshBasicMaterial);
    const position = dome.geometry.getAttribute('position');
    const color = dome.geometry.getAttribute('color');
    let top = 0;
    for (let i = 1; i < position.count; i++) if (position.getY(i) > position.getY(top)) top = i;
    expect(new Color(color.getX(top), color.getY(top), color.getZ(top)).getHex()).toBe(SKY_TOP);
  });
});

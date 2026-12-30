import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';

import { FOG_FAR } from '../../core/course.ts';
import { SUN_DIRECTION } from '../../core/sky.ts';
import { FOG_DENSITY, installSkyFog, SKY_FOG_CHUNKS } from '../skyFog.ts';

const fogAt = (metres: number) => 1 - Math.exp(-((FOG_DENSITY * metres) ** 2));

describe('sky fog', () => {
  it('keeps the near course clear and has the far end almost gone by the mountain ranges', () => {
    expect(fogAt(20)).toBeLessThan(0.08);
    expect(fogAt(30)).toBeLessThan(0.16);
    expect(fogAt(FOG_FAR)).toBeGreaterThan(0.9);
  });

  it('tints exponential fog toward the sun with the glow the sky dome uses', () => {
    const fragment = SKY_FOG_CHUNKS.fog_fragment;
    expect(fragment).toContain('#ifdef FOG_EXP2');
    expect(fragment).toContain('sunGlow(');
    expect(SKY_FOG_CHUNKS.fog_pars_fragment).toContain(SUN_DIRECTION.x.toFixed(6));
    expect(SKY_FOG_CHUNKS.fog_pars_fragment).toContain(SUN_DIRECTION.z.toFixed(6));
  });

  it('leaves linear fog as three draws it', () => {
    expect(ShaderChunk.fog_fragment).toContain(
      'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',
    );
    expect(SKY_FOG_CHUNKS.fog_fragment).toContain(
      'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',
    );
    expect(SKY_FOG_CHUNKS.fog_pars_fragment).toContain('uniform float fogNear;');
    expect(SKY_FOG_CHUNKS.fog_pars_fragment).toContain('uniform float fogFar;');
  });

  it('passes the view-space position the fragment needs for its direction', () => {
    expect(SKY_FOG_CHUNKS.fog_vertex).toContain('vFogView = mvPosition.xyz;');
    expect(SKY_FOG_CHUNKS.fog_pars_vertex).toContain('varying vec3 vFogView;');
    expect(SKY_FOG_CHUNKS.fog_pars_fragment).toContain('varying vec3 vFogView;');
  });

  it('replaces three fog chunks for every material compiled after it is installed', () => {
    installSkyFog();
    expect(ShaderChunk.fog_fragment).toBe(SKY_FOG_CHUNKS.fog_fragment);
    expect(ShaderChunk.fog_vertex).toBe(SKY_FOG_CHUNKS.fog_vertex);
  });

  it('shows exponential fog in the sky dome colours: tone mapped and output encoded like the dome', () => {
    const fragment = SKY_FOG_CHUNKS.fog_fragment;
    expect(fragment).toContain('#ifdef TONE_MAPPING');
    expect(fragment).toContain('toneMapping(');
    expect(fragment).toContain('linearToOutputTexel(');
    expect(SKY_FOG_CHUNKS.fog_pars_fragment).toContain('const vec3 FOG_HORIZON = ');
  });
});

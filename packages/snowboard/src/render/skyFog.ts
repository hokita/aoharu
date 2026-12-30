import { Color, ShaderChunk } from 'three';

import { FOG_FAR } from '../core/course.ts';
import { SKY, SUN_DIRECTION } from '../core/sky.ts';
import { SUN_GLOW_GLSL } from './sunGlow.ts';

const FOG_AT_FAR = 0.92;

export const FOG_DENSITY = Math.sqrt(-Math.log(1 - FOG_AT_FAR)) / FOG_FAR;

const vec3 = (x: number, y: number, z: number) =>
  `vec3(${x.toFixed(6)}, ${y.toFixed(6)}, ${z.toFixed(6)})`;
const glow = new Color(SKY.glow);
const horizon = new Color(SKY.horizon);

const fog_pars_vertex = `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogView;
#endif
`;

const fog_vertex = `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogView = mvPosition.xyz;
#endif
`;

const fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogView;
  #ifdef FOG_EXP2
    uniform float fogDensity;
    const vec3 FOG_SUN = ${vec3(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z)};
    const vec3 FOG_HORIZON = ${vec3(horizon.r, horizon.g, horizon.b)};
    const vec3 FOG_GLOW = ${vec3(glow.r, glow.g, glow.b)};
    ${SUN_GLOW_GLSL}
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;

const fog_fragment = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    vec3 fogSunView = normalize( ( viewMatrix * vec4( FOG_SUN, 0.0 ) ).xyz );
    float fogToSun = max( dot( normalize( vFogView ), fogSunView ), 0.0 );
    vec3 fogTint = FOG_HORIZON + FOG_GLOW * sunGlow( fogToSun );
    #ifdef TONE_MAPPING
      fogTint = toneMapping( fogTint );
    #endif
    fogTint = linearToOutputTexel( vec4( fogTint, 1.0 ) ).rgb;
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    vec3 fogTint = fogColor;
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTint, fogFactor );
#endif
`;

export const SKY_FOG_CHUNKS = { fog_pars_vertex, fog_vertex, fog_pars_fragment, fog_fragment };

export function installSkyFog(): void {
  Object.assign(ShaderChunk, SKY_FOG_CHUNKS);
}

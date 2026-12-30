import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import { BackSide, Color, type Group, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

import { SKY, SUN_DIRECTION } from '../core/sky.ts';
import { BACKDROP_URL } from './glbUrls.ts';
import { rangeParts } from './mountainRanges.ts';
import { SUN_GLOW_GLSL } from './sunGlow.ts';

const DOME_RADIUS = 196;
const BACKDROP_ORDER = -10;

const skyVertex = `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const skyFragment = `
${SUN_GLOW_GLSL}
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 glow;
uniform vec3 sun;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  float height = clamp(direction.y, 0.0, 1.0);
  vec3 colour = mix(horizon, zenith, pow(height, 0.3));
  float toSun = max(dot(direction, sun), 0.0);
  colour += glow * sunGlow(toSun);
  colour = mix(colour, vec3(1.6, 1.5, 1.35), smoothstep(0.99955, 0.9998, toSun));
  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function skyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    uniforms: {
      zenith: { value: new Color(SKY.zenith) },
      horizon: { value: new Color(SKY.horizon) },
      glow: { value: new Color(SKY.glow) },
      sun: { value: new Vector3(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z) },
    },
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
}

function MountainRanges() {
  const { scene } = useGLTF(BACKDROP_URL);
  const parts = useMemo(() => rangeParts(scene), [scene]);
  return parts.map((part) => (
    <mesh
      key={part.name}
      geometry={part.geometry}
      material={part.material}
      renderOrder={BACKDROP_ORDER + 1}
      frustumCulled={false}
    />
  ));
}

export function Sky() {
  const backdrop = useRef<Group>(null);
  const shapes = useMemo(
    () => ({
      dome: new SphereGeometry(DOME_RADIUS, 32, 16),
      sky: skyMaterial(),
    }),
    [],
  );

  useFrame(({ camera }) => {
    backdrop.current?.position.copy(camera.position);
  });

  return (
    <group ref={backdrop}>
      <mesh
        geometry={shapes.dome}
        material={shapes.sky}
        renderOrder={BACKDROP_ORDER}
        frustumCulled={false}
      />
      <Suspense fallback={null}>
        <MountainRanges />
      </Suspense>
    </group>
  );
}

useGLTF.preload(BACKDROP_URL);

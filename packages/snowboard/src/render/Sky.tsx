import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';

import { MOUNTAIN_RINGS, mountainRing } from '../core/mountains.ts';
import { SKY, SUN_DIRECTION } from '../core/sky.ts';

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
  colour += glow * (0.3 * pow(toSun, 14.0) + 0.9 * pow(toSun, 120.0));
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

function ringGeometry(index: number): BufferGeometry {
  const spec = MOUNTAIN_RINGS[index];
  if (!spec) throw new Error(`no mountain ring ${index}`);
  const ring = mountainRing(spec);
  const colors = new Float32Array(ring.colors);
  const linear = new Color();
  for (let i = 0; i < colors.length; i += 3) {
    linear.setRGB(colors[i] ?? 0, colors[i + 1] ?? 0, colors[i + 2] ?? 0).convertSRGBToLinear();
    colors.set([linear.r, linear.g, linear.b], i);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(ring.positions), 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setIndex(ring.indices);
  return geometry;
}

export function Sky() {
  const backdrop = useRef<Group>(null);
  const shapes = useMemo(
    () => ({
      dome: new SphereGeometry(DOME_RADIUS, 32, 16),
      sky: skyMaterial(),
      rings: MOUNTAIN_RINGS.map((_, index) => ringGeometry(index)),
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
      {shapes.rings.map((geometry, index) => (
        <mesh
          key={geometry.uuid}
          geometry={geometry}
          renderOrder={BACKDROP_ORDER + shapes.rings.length - index}
          frustumCulled={false}
        >
          <meshBasicMaterial vertexColors fog={false} depthWrite={false} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

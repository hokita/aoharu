import {
  BackSide,
  Color,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

import { SKY } from '../core/sky.ts';

export const RIDER_ENVIRONMENT = {
  zenith: SKY.zenith,
  horizon: SKY.horizon,
  snow: '#d9dce8',
  intensity: 0.35,
};

const vertex = `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export function environmentFragment(): string {
  return `
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 snow;
varying vec3 vDirection;
void main() {
  float height = normalize(vDirection).y;
  vec3 sky = mix(horizon, zenith, pow(clamp(height, 0.0, 1.0), 0.3));
  gl_FragColor = vec4(mix(snow, sky, smoothstep(-0.08, 0.04, height)), 1.0);
}
`;
}

function environmentScene(): Scene {
  const scene = new Scene();
  const material = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: environmentFragment(),
    uniforms: {
      zenith: { value: new Color(RIDER_ENVIRONMENT.zenith) },
      horizon: { value: new Color(RIDER_ENVIRONMENT.horizon) },
      snow: { value: new Color(RIDER_ENVIRONMENT.snow) },
    },
    side: BackSide,
    depthWrite: false,
  });
  scene.add(new Mesh(new SphereGeometry(1, 32, 16), material));
  return scene;
}

export function riderEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const generator = new PMREMGenerator(renderer);
  const scene = environmentScene();
  const target = generator.fromScene(scene, 0, 0.1, 10);
  generator.dispose();
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    node.material.dispose();
  });
  return target;
}

export function applyRiderEnvironment(root: Object3D, envMap: Texture): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    const material = node.material;
    material.envMapIntensity = RIDER_ENVIRONMENT.intensity;
    if (material.envMap === envMap) return;
    material.envMap = envMap;
    material.needsUpdate = true;
  });
}

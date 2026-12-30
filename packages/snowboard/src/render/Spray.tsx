import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo, useRef } from 'react';
import { CanvasTexture, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';

import {
  type CarveInput,
  createSpray,
  emitCarve,
  emitLanding,
  puffSize,
  SPRAY_POOL,
  stepSpray,
} from '../core/spray.ts';

export type SprayFeed = CarveInput & { landing: number | null };

const PUFF_PIXELS = 64;
const PUFF_COLOUR = '#ffffff';

function puffTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PUFF_PIXELS;
  const context = canvas.getContext('2d');
  if (context) {
    const half = PUFF_PIXELS / 2;
    const gradient = context.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.55, 'rgba(250,252,255,0.75)');
    gradient.addColorStop(0.8, 'rgba(150,166,196,0.35)');
    gradient.addColorStop(1, 'rgba(150,166,196,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, PUFF_PIXELS, PUFF_PIXELS);
  }
  return new CanvasTexture(canvas);
}

export function Spray({ feed }: { feed: RefObject<SprayFeed> }) {
  const mesh = useRef<InstancedMesh>(null);
  const spray = useMemo(() => createSpray(SPRAY_POOL), []);
  const texture = useMemo(puffTexture, []);
  const motion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const scratch = useMemo(
    () => ({
      matrix: new Matrix4(),
      at: new Vector3(),
      size: new Vector3(),
      turn: new Quaternion(),
    }),
    [],
  );

  useFrame(({ camera }, delta) => {
    const input = feed.current;
    const calm = motion.matches;
    if (!calm) emitCarve(spray, input, delta, Math.random);
    if (input.landing !== null) {
      emitLanding(spray, input.position, input.landing, calm, Math.random);
      input.landing = null;
    }
    stepSpray(spray, delta);
    const target = mesh.current;
    if (!target) return;
    const { matrix, at, size, turn } = scratch;
    target.getWorldQuaternion(turn).invert();
    turn.multiply(camera.quaternion);
    for (let i = 0; i < SPRAY_POOL; i++) {
      const scale = puffSize(spray.age[i] ?? 0, spray.life[i] ?? 0);
      at.fromArray(spray.position, i * 3);
      size.setScalar(scale);
      target.setMatrixAt(i, matrix.compose(at, turn, size));
    }
    target.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, SPRAY_POOL]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={texture}
        color={PUFF_COLOUR}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </instancedMesh>
  );
}

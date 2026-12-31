import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import {
  Color,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';

import {
  createSpray,
  emitLanding,
  emitRide,
  puffOpacity,
  puffSize,
  type RideInput,
  type SprayStyle,
  stepSpray,
} from '../core/spray.ts';
import { chunkAtlas, sprayChunkMaterial } from './sprayChunkMaterial.ts';

export type SprayFeed = RideInput & { landing: number | null };

const LIT_SNOW = new Color('#f3f5fa').multiplyScalar(1.25);
const VIEW_AXIS = new Vector3(0, 0, 1);

type Props = { feed: RefObject<SprayFeed>; pool: number; style: SprayStyle };

export function Spray({ feed, pool, style }: Props) {
  const mesh = useRef<InstancedMesh>(null);
  const spray = useMemo(() => createSpray(pool), [pool]);
  const parts = useMemo(() => {
    const geometry = new PlaneGeometry(1, 1);
    const atlas = chunkAtlas();
    const frames = new InstancedBufferAttribute(new Float32Array(pool), 1);
    const fades = new InstancedBufferAttribute(new Float32Array(pool), 1);
    const shades = new InstancedBufferAttribute(new Float32Array(pool).fill(1), 1);
    geometry.setAttribute('chunkFrame', frames);
    geometry.setAttribute('chunkFade', fades);
    geometry.setAttribute('chunkShade', shades);
    const material = sprayChunkMaterial(
      new MeshBasicMaterial({
        map: atlas,
        color: LIT_SNOW,
        transparent: true,
        depthWrite: false,
      }),
    );
    return { geometry, material, atlas, frames, fades, shades };
  }, [pool]);
  useEffect(
    () => () => {
      parts.geometry.dispose();
      parts.material.dispose();
      parts.atlas.dispose();
    },
    [parts],
  );
  const motion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), []);
  const scratch = useMemo(
    () => ({
      matrix: new Matrix4(),
      at: new Vector3(),
      size: new Vector3(),
      facing: new Quaternion(),
      turn: new Quaternion(),
      roll: new Quaternion(),
    }),
    [],
  );

  useFrame(({ camera }, delta) => {
    const input = feed.current;
    const calm = motion.matches;
    if (!calm) emitRide(spray, input, delta, Math.random, style);
    if (input.landing !== null) {
      emitLanding(spray, input.position, input.landing, calm, Math.random);
      input.landing = null;
    }
    stepSpray(spray, delta);
    const target = mesh.current;
    if (!target) return;
    const { matrix, at, size, facing, turn, roll } = scratch;
    target.getWorldQuaternion(facing).invert();
    facing.multiply(camera.quaternion);
    for (let i = 0; i < pool; i++) {
      const age = spray.age[i] ?? 0;
      const life = spray.life[i] ?? 0;
      at.fromArray(spray.position, i * 3);
      size.setScalar(puffSize(age, life) * (spray.scale[i] ?? 1));
      roll.setFromAxisAngle(VIEW_AXIS, (spray.spin[i] ?? 0) * age + (spray.frame[i] ?? 0));
      turn.copy(facing).multiply(roll);
      target.setMatrixAt(i, matrix.compose(at, turn, size));
      parts.frames.setX(i, spray.frame[i] ?? 0);
      parts.fades.setX(i, puffOpacity(age, life));
      parts.shades.setX(i, spray.shade[i] ?? 1);
    }
    target.instanceMatrix.needsUpdate = true;
    parts.frames.needsUpdate = true;
    parts.fades.needsUpdate = true;
    parts.shades.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[parts.geometry, parts.material, pool]} frustumCulled={false} />
  );
}

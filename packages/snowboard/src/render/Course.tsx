import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, type InstancedMesh, type Mesh, Object3D } from 'three';

import {
  PISTE_HALF_WIDTH,
  POLE_SPACING,
  SEGMENT_LENGTH,
  type SegmentItems,
  segmentItems,
  segmentWindow,
} from '../core/course.ts';
import { toSlope } from '../core/slope.ts';
import { kickerGeometry } from '../shapes/kicker.ts';
import {
  COLORS,
  netGeometry,
  netTexture,
  pineNeedles,
  pineSnow,
  poleGeometry,
  trunkGeometry,
} from './courseMeshes.ts';
import { corduroyMaps, glintRoughness } from './snowTextures.ts';

const WINDOW = segmentWindow(0);
const WINDOW_SEGMENTS = WINDOW.last - WINDOW.first + 1;
const WINDOW_LENGTH = WINDOW_SEGMENTS * SEGMENT_LENGTH;
const MAX_PINES = WINDOW_SEGMENTS * segmentItems(0).pines.length;
const MAX_POLES = WINDOW_SEGMENTS * (SEGMENT_LENGTH / POLE_SPACING);
const OFF_PISTE_SIZE = 260;

type Layer = 'pines' | 'poles' | 'nets' | 'kickers';
type Instances = Record<Layer | 'snow' | 'trunks', InstancedMesh | null>;

const placer = new Object3D();

function place(
  mesh: InstancedMesh | null,
  spots: { x: number; z: number; scale?: number; yaw?: number }[],
) {
  if (!mesh) return;
  spots.forEach((spot, i) => {
    placer.position.set(spot.x, 0, spot.z);
    placer.rotation.set(0, spot.yaw ?? 0, 0);
    placer.scale.setScalar(spot.scale ?? 1);
    placer.updateMatrix();
    mesh.setMatrixAt(i, placer.matrix);
  });
  mesh.count = spots.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function gather(first: number, last: number): SegmentItems {
  const all: SegmentItems = { pines: [], poles: [], nets: [], kickers: [] };
  for (let i = first; i <= last; i++) {
    const items = segmentItems(i);
    all.pines.push(...items.pines);
    all.poles.push(...items.poles);
    all.nets.push(...items.nets);
    all.kickers.push(...items.kickers);
  }
  return all;
}

export function Course({ glints }: { glints: boolean }) {
  const meshes = useRef<Instances>({
    pines: null,
    snow: null,
    trunks: null,
    poles: null,
    nets: null,
    kickers: null,
  });
  const piste = useRef<Mesh>(null);
  const offPiste = useRef<Mesh>(null);
  const shownFirst = useRef<number | null>(null);
  const shapes = useMemo(
    () => ({
      needles: pineNeedles(),
      snow: pineSnow(),
      kicker: kickerGeometry(),
      trunk: trunkGeometry(),
      pole: poleGeometry(),
      netPanel: netGeometry(),
      corduroy: corduroyMaps(),
      glint: glintRoughness(WINDOW_LENGTH),
      net: netTexture(),
    }),
    [],
  );

  useFrame(({ camera }) => {
    const eye = toSlope(camera.position);
    const { first, last } = segmentWindow(eye.z);
    const start = first * SEGMENT_LENGTH;
    piste.current?.position.set(0, 0.005, start + WINDOW_LENGTH / 2);
    offPiste.current?.position.set(eye.x, 0, start + WINDOW_LENGTH / 2);
    if (shownFirst.current === first) return;
    shownFirst.current = first;
    const items = gather(first, last);
    const m = meshes.current;
    place(m.pines, items.pines);
    place(m.snow, items.pines);
    place(m.trunks, items.pines);
    place(m.poles, items.poles);
    place(m.nets, items.nets);
    place(m.kickers, items.kickers);
  });

  const bind = (layer: keyof Instances) => (mesh: InstancedMesh | null) => {
    meshes.current[layer] = mesh;
  };

  return (
    <>
      <mesh ref={offPiste} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[OFF_PISTE_SIZE, OFF_PISTE_SIZE]} />
        <meshLambertMaterial color={COLORS.offPiste} />
      </mesh>
      <mesh ref={piste} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[PISTE_HALF_WIDTH * 2, WINDOW_LENGTH]} />
        {glints ? (
          <meshStandardMaterial
            map={shapes.corduroy.map}
            normalMap={shapes.corduroy.normalMap}
            roughnessMap={shapes.glint}
            metalness={0}
          />
        ) : (
          <meshLambertMaterial map={shapes.corduroy.map} normalMap={shapes.corduroy.normalMap} />
        )}
      </mesh>
      <instancedMesh ref={bind('trunks')} args={[shapes.trunk, undefined, MAX_PINES]} castShadow>
        <meshLambertMaterial color={COLORS.trunk} />
      </instancedMesh>
      <instancedMesh ref={bind('pines')} args={[shapes.needles, undefined, MAX_PINES]} castShadow>
        <meshLambertMaterial color={COLORS.needles} flatShading />
      </instancedMesh>
      <instancedMesh ref={bind('snow')} args={[shapes.snow, undefined, MAX_PINES]}>
        <meshLambertMaterial color={COLORS.snowCap} flatShading />
      </instancedMesh>
      <instancedMesh ref={bind('poles')} args={[shapes.pole, undefined, MAX_POLES]} castShadow>
        <meshLambertMaterial color={COLORS.marker} />
      </instancedMesh>
      <instancedMesh ref={bind('nets')} args={[shapes.netPanel, undefined, WINDOW_SEGMENTS]}>
        <meshBasicMaterial map={shapes.net} transparent alphaTest={0.3} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh
        ref={bind('kickers')}
        args={[shapes.kicker, undefined, WINDOW_SEGMENTS]}
        castShadow
        receiveShadow
      >
        <meshLambertMaterial color={COLORS.kicker} flatShading />
      </instancedMesh>
    </>
  );
}

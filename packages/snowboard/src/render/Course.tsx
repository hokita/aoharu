import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { InstancedBufferAttribute, type InstancedMesh, type Mesh, Object3D, Vector3 } from 'three';
import { crownFade, type PineSpot } from '../core/camera.ts';
import {
  KICKER,
  NEAR_SEGMENTS,
  NET_SECTION_LENGTH,
  netSections,
  PISTE_HALF_WIDTH,
  POLE_SPACING,
  SEGMENT_LENGTH,
  type SegmentItems,
  segmentItems,
  segmentWindow,
  spruceDetail,
} from '../core/course.ts';
import { modelUrl } from '../core/modelUrl.ts';
import { SHADOW_ONLY_LAYER } from '../core/shadow.ts';
import { toSlope } from '../core/slope.ts';
import { CHASE_BACK } from '../core/view.ts';
import { crownFadeMaterial } from './crownFadeMaterial.ts';
import { type PropPart, propParts } from './propParts.ts';
import { corduroyMaps, glintRoughness } from './snowTextures.ts';

const PROPS_URL = modelUrl(import.meta.env.BASE_URL, 'models/props.glb', __MODEL_VERSIONS__);
const WINDOW = segmentWindow(0);
const WINDOW_SEGMENTS = WINDOW.last - WINDOW.first + 1;
const WINDOW_LENGTH = WINDOW_SEGMENTS * SEGMENT_LENGTH;
const PINES_PER_SEGMENT = segmentItems(0).pines.length;
const MAX_PINES = WINDOW_SEGMENTS * PINES_PER_SEGMENT;
const MAX_NEAR_PINES = NEAR_SEGMENTS * PINES_PER_SEGMENT;
const MAX_POLES = WINDOW_SEGMENTS * (SEGMENT_LENGTH / POLE_SPACING);
const MAX_NET_SECTIONS = WINDOW_SEGMENTS * (SEGMENT_LENGTH / NET_SECTION_LENGTH);
const OFF_PISTE_SIZE = 260;
const OFF_PISTE_COLOR = '#eef3f8';
const KICKER_SIZE: Size = [KICKER.width, KICKER.height, KICKER.length];

type Layer = 'spruces' | 'spruceShadows' | 'farSpruces' | 'poles' | 'nets' | 'kickers';
type Size = [number, number, number];
type Spot = { x: number; z: number; scale?: number; yaw?: number };

const placer = new Object3D();
const forward = new Vector3();

function fadingParts(parts: PropPart[], fade: InstancedBufferAttribute): PropPart[] {
  return parts.map(({ geometry, material }) => {
    geometry.setAttribute('crownFade', fade);
    return {
      geometry,
      material: Array.isArray(material)
        ? material.map(crownFadeMaterial)
        : crownFadeMaterial(material),
    };
  });
}

function fadeCrowns(
  fade: InstancedBufferAttribute,
  pines: PineSpot[],
  eye: Vector3,
  look: Vector3,
) {
  const eyeOnSlope = toSlope(eye);
  const ahead = toSlope(look);
  const across = Math.hypot(ahead.x, ahead.z) || 1;
  const rider = {
    x: eyeOnSlope.x + (ahead.x / across) * CHASE_BACK,
    y: eyeOnSlope.y,
    z: eyeOnSlope.z + (ahead.z / across) * CHASE_BACK,
  };
  let changed = false;
  pines.forEach((pine, i) => {
    const value = crownFade(pine, eyeOnSlope, rider);
    if (fade.getX(i) !== value) {
      fade.setX(i, value);
      changed = true;
    }
  });
  if (changed) fade.needsUpdate = true;
}

function place(meshes: (InstancedMesh | null)[], spots: Spot[], size: Size = [1, 1, 1]) {
  for (const mesh of meshes) {
    if (!mesh) continue;
    spots.forEach((spot, i) => {
      const scale = spot.scale ?? 1;
      placer.position.set(spot.x, 0, spot.z);
      placer.rotation.set(0, spot.yaw ?? 0, 0);
      placer.scale.set(size[0] * scale, size[1] * scale, size[2] * scale);
      placer.updateMatrix();
      mesh.setMatrixAt(i, placer.matrix);
    });
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
}

type Gathered = SegmentItems & { farPines: SegmentItems['pines'] };

function gather(first: number, last: number, eyeSegment: number): Gathered {
  const all: Gathered = { pines: [], farPines: [], poles: [], nets: [], kickers: [] };
  for (let i = first; i <= last; i++) {
    const items = segmentItems(i);
    const detail = spruceDetail(i, eyeSegment);
    if (detail === 'near') all.pines.push(...items.pines);
    if (detail === 'far') all.farPines.push(...items.pines);
    all.poles.push(...items.poles);
    all.nets.push(...items.nets.flatMap(netSections));
    all.kickers.push(...items.kickers);
  }
  return all;
}

type LayerProps = {
  parts: PropPart[];
  count: number;
  bind: (index: number) => (mesh: InstancedMesh | null) => void;
  castShadow?: boolean;
  receiveShadow?: boolean;
  shadowOnly?: boolean;
};

function PropLayer({
  parts,
  count,
  bind,
  castShadow = true,
  receiveShadow = false,
  shadowOnly = false,
}: LayerProps) {
  return parts.map((part, index) => (
    <instancedMesh
      key={part.geometry.uuid}
      ref={(mesh) => {
        if (mesh && shadowOnly) mesh.layers.set(SHADOW_ONLY_LAYER);
        bind(index)(mesh);
      }}
      args={[part.geometry, part.material, count]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  ));
}

export function Course({ glints }: { glints: boolean }) {
  const meshes = useRef<Record<Layer, (InstancedMesh | null)[]>>({
    spruces: [],
    spruceShadows: [],
    farSpruces: [],
    poles: [],
    nets: [],
    kickers: [],
  });
  const piste = useRef<Mesh>(null);
  const offPiste = useRef<Mesh>(null);
  const shownFirst = useRef<number | null>(null);
  const nearPines = useRef<PineSpot[]>([]);
  const [fade] = useState(
    () => new InstancedBufferAttribute(new Float32Array(MAX_NEAR_PINES).fill(1), 1),
  );
  const { scene } = useGLTF(PROPS_URL);
  const props = useMemo(
    () => ({
      spruce: fadingParts(propParts(scene, 'spruce'), fade),
      farSpruce: propParts(scene, 'spruce_far'),
      pole: propParts(scene, 'pole'),
      net: propParts(scene, 'net'),
      kicker: propParts(scene, 'kicker'),
    }),
    [scene, fade],
  );
  const snow = useMemo(
    () => ({ corduroy: corduroyMaps(), glint: glintRoughness(WINDOW_LENGTH) }),
    [],
  );

  useFrame(({ camera }) => {
    const eye = toSlope(camera.position);
    const { first, last } = segmentWindow(eye.z);
    const start = first * SEGMENT_LENGTH;
    piste.current?.position.set(0, 0.005, start + WINDOW_LENGTH / 2);
    offPiste.current?.position.set(eye.x, 0, start + WINDOW_LENGTH / 2);
    fadeCrowns(fade, nearPines.current, camera.position, camera.getWorldDirection(forward));
    if (shownFirst.current === first) return;
    shownFirst.current = first;
    const items = gather(first, last, Math.floor(eye.z / SEGMENT_LENGTH));
    const m = meshes.current;
    nearPines.current = items.pines;
    place(m.spruces, items.pines);
    place(m.spruceShadows, items.pines);
    place(m.farSpruces, items.farPines);
    place(m.poles, items.poles);
    place(m.nets, items.nets);
    place(m.kickers, items.kickers, KICKER_SIZE);
  });

  const bind = (layer: Layer) => (index: number) => (mesh: InstancedMesh | null) => {
    meshes.current[layer][index] = mesh;
  };

  return (
    <>
      <mesh ref={offPiste} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[OFF_PISTE_SIZE, OFF_PISTE_SIZE]} />
        <meshLambertMaterial color={OFF_PISTE_COLOR} />
      </mesh>
      <mesh ref={piste} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[PISTE_HALF_WIDTH * 2, WINDOW_LENGTH]} />
        {glints ? (
          <meshStandardMaterial
            map={snow.corduroy.map}
            normalMap={snow.corduroy.normalMap}
            roughnessMap={snow.glint}
            metalness={0}
          />
        ) : (
          <meshLambertMaterial map={snow.corduroy.map} normalMap={snow.corduroy.normalMap} />
        )}
      </mesh>
      <PropLayer
        parts={props.spruce}
        count={MAX_NEAR_PINES}
        bind={bind('spruces')}
        castShadow={false}
      />
      <PropLayer
        parts={props.farSpruce}
        count={MAX_NEAR_PINES}
        bind={bind('spruceShadows')}
        shadowOnly
      />
      <PropLayer
        parts={props.farSpruce}
        count={MAX_PINES}
        bind={bind('farSpruces')}
        castShadow={false}
      />
      <PropLayer parts={props.pole} count={MAX_POLES} bind={bind('poles')} />
      <PropLayer parts={props.net} count={MAX_NET_SECTIONS} bind={bind('nets')} />
      <PropLayer
        parts={props.kicker}
        count={WINDOW_SEGMENTS}
        bind={bind('kickers')}
        receiveShadow
      />
    </>
  );
}

useGLTF.preload(PROPS_URL);

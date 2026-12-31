import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo, useRef, useState } from 'react';
import {
  InstancedBufferAttribute,
  type InstancedMesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
} from 'three';
import {
  KICKER,
  MAX_ROCKS_PER_SEGMENT,
  NEAR_SEGMENTS,
  NET_SECTION_LENGTH,
  nearBandStart,
  PISTE_HALF_WIDTH,
  POLE_SPACING,
  SEGMENT_LENGTH,
  type SegmentItems,
  segmentItems,
  segmentWindow,
  spruceDetail,
} from '../core/course.ts';
import type { PineSpot } from '../core/crowns.ts';
import { crownSpot, type Size, splitForest } from '../core/forest.ts';
import { type RowPlanner, rowPlanner } from '../core/groundRows.ts';
import type { Vec3 } from '../core/ride.ts';
import { toSlope } from '../core/slope.ts';
import { groundStrip, layStrip, type Strip } from '../shapes/groundStrip.ts';
import { crownFadeMaterial } from './crownFadeMaterial.ts';
import { PROPS_URL } from './glbUrls.ts';
import { fadeCrowns, fill, instancedParts, PropLayer, place } from './propLayers.tsx';
import { propParts } from './propParts.ts';
import { snowLoadMaterial } from './snowLoadMaterial.ts';
import {
  glintRoughness,
  looseSnowNormal,
  PISTE_AVERAGE,
  snowFadeMaterial,
  snowMaps,
  tilesOver,
} from './snowTextures.ts';

const WINDOW = segmentWindow(0);
const WINDOW_SEGMENTS = WINDOW.last - WINDOW.first + 1;
const WINDOW_LENGTH = WINDOW_SEGMENTS * SEGMENT_LENGTH;
const PINES_PER_SEGMENT = segmentItems(0).pines.length;
const MAX_PINES = WINDOW_SEGMENTS * PINES_PER_SEGMENT;
const MAX_NEAR_PINES = NEAR_SEGMENTS * PINES_PER_SEGMENT;
const MAX_POLES = WINDOW_SEGMENTS * (SEGMENT_LENGTH / POLE_SPACING);
const MAX_ROCKS = WINDOW_SEGMENTS * MAX_ROCKS_PER_SEGMENT;
const MAX_NET_SECTIONS = WINDOW_SEGMENTS * (SEGMENT_LENGTH / NET_SECTION_LENGTH);
const OFF_PISTE_SIZE = 260;
const OFF_PISTE_COLOR = '#eef3f8';
const LOOSE_SNOW_TILE = 4;
const PISTE_WIDTH = PISTE_HALF_WIDTH * 2;
const KICKER_SIZE: Size = [KICKER.width, KICKER.height, KICKER.length];
const GROUND_ROWS = WINDOW_LENGTH;
const PISTE_LIFT = 0.005;
const UNDER_PISTE_OVERLAP = 0.5;
const HOLE_HALF_WIDTH = PISTE_HALF_WIDTH - UNDER_PISTE_OVERLAP;

const PISTE_STRIP: Strip = {
  spans: 1,
  span: ({ centre }, _, out) => {
    out.left = centre - PISTE_HALF_WIDTH;
    out.right = centre + PISTE_HALF_WIDTH;
  },
  uOrigin: ({ centre }) => centre - PISTE_HALF_WIDTH,
  lift: PISTE_LIFT,
  uvSize: { across: PISTE_WIDTH, along: WINDOW_LENGTH },
};

function offPisteStrip(middle: number): Strip {
  const outerLeft = middle - OFF_PISTE_SIZE / 2;
  const outerRight = middle + OFF_PISTE_SIZE / 2;
  const within = (x: number) => Math.min(outerRight, Math.max(outerLeft, x));
  return {
    spans: 2,
    span: ({ centre }, index, out) => {
      out.left = index === 0 ? outerLeft : within(centre + HOLE_HALF_WIDTH);
      out.right = index === 0 ? within(centre - HOLE_HALF_WIDTH) : outerRight;
    },
    uOrigin: () => 0,
    lift: 0,
    uvSize: { across: OFF_PISTE_SIZE, along: OFF_PISTE_SIZE },
  };
}

type Layer =
  | 'spruces'
  | 'larches'
  | 'spruceShadows'
  | 'larchShadows'
  | 'farSpruces'
  | 'farLarches'
  | 'rocks'
  | 'poles'
  | 'nets'
  | 'kickers'
  | 'boxes'
  | 'rails';

type Gathered = SegmentItems & { farPines: SegmentItems['pines'] };

function gather(first: number, last: number, bandStart: number, downhill: boolean): Gathered {
  const all: Gathered = {
    pines: [],
    farPines: [],
    poles: [],
    nets: [],
    kickers: [],
    rails: [],
    rocks: [],
  };
  for (let i = first; i <= last; i++) {
    const items = segmentItems(i);
    const detail = spruceDetail(i, bandStart, downhill);
    if (detail === 'near') all.pines.push(...items.pines);
    if (detail === 'far') all.farPines.push(...items.pines);
    all.poles.push(...items.poles);
    all.nets.push(...items.nets);
    all.kickers.push(...items.kickers);
    all.rails.push(...items.rails);
    all.rocks.push(...items.rocks);
  }
  return all;
}

const perInstance = (count: number, value: number) =>
  new InstancedBufferAttribute(new Float32Array(count).fill(value), 1);

function pisteMaterials() {
  const maps = snowMaps(tilesOver(PISTE_WIDTH, WINDOW_LENGTH));
  const loose = looseSnowNormal(tilesOver(OFF_PISTE_SIZE, OFF_PISTE_SIZE, LOOSE_SNOW_TILE));
  return {
    piste: snowFadeMaterial(new MeshLambertMaterial(maps), 'piste', PISTE_AVERAGE),
    glinting: snowFadeMaterial(
      new MeshStandardMaterial({
        ...maps,
        roughnessMap: glintRoughness(PISTE_WIDTH, WINDOW_LENGTH),
        metalness: 0,
      }),
      'piste-glints',
      PISTE_AVERAGE,
    ),
    offPiste: snowFadeMaterial(
      new MeshLambertMaterial({ color: OFF_PISTE_COLOR, normalMap: loose }),
      'loose',
      null,
    ),
  };
}

type CourseProps = { glints: boolean; rider: RefObject<Vec3> };

export function Course({ glints, rider }: CourseProps) {
  const meshes = useRef<Record<Layer, (InstancedMesh | null)[]>>({
    spruces: [],
    larches: [],
    spruceShadows: [],
    larchShadows: [],
    farSpruces: [],
    farLarches: [],
    rocks: [],
    poles: [],
    nets: [],
    kickers: [],
    boxes: [],
    rails: [],
  });
  const [ground] = useState(() => ({
    piste: groundStrip(GROUND_ROWS, PISTE_STRIP),
    offPiste: groundStrip(GROUND_ROWS, offPisteStrip(0)),
  }));
  const planner = useRef<{ first: number; plan: RowPlanner } | null>(null);
  const laidPiste = useRef<string | null>(null);
  const laidOffPiste = useRef<string | null>(null);
  const shownWindow = useRef<string | null>(null);
  const nearCrowns = useRef<{ spruces: PineSpot[]; larches: PineSpot[] }>({
    spruces: [],
    larches: [],
  });
  const [attributes] = useState(() => ({
    spruceFade: perInstance(MAX_NEAR_PINES, 1),
    larchFade: perInstance(MAX_NEAR_PINES, 1),
    nearLoad: perInstance(MAX_NEAR_PINES, 0),
    farLoad: perInstance(MAX_PINES, 0),
  }));
  const { scene } = useGLTF(PROPS_URL);
  const props = useMemo(() => {
    const a = attributes;
    const nearSpruce = instancedParts(
      propParts(scene, 'spruce'),
      'crownFade',
      a.spruceFade,
      crownFadeMaterial,
    );
    return {
      spruce: instancedParts(nearSpruce, 'snowLoad', a.nearLoad, snowLoadMaterial),
      larch: instancedParts(propParts(scene, 'larch'), 'crownFade', a.larchFade, crownFadeMaterial),
      spruceShadow: propParts(scene, 'spruce_far'),
      farSpruce: instancedParts(
        propParts(scene, 'spruce_far'),
        'snowLoad',
        a.farLoad,
        snowLoadMaterial,
      ),
      farLarch: propParts(scene, 'larch_far'),
      rock: propParts(scene, 'rock'),
      pole: propParts(scene, 'pole'),
      net: propParts(scene, 'net'),
      kicker: propParts(scene, 'kicker'),
      box: propParts(scene, 'box'),
      rail: propParts(scene, 'rail'),
    };
  }, [scene, attributes]);
  const snow = useMemo(() => pisteMaterials(), []);

  useFrame(({ camera }) => {
    const eye = toSlope(camera.position);
    const { first, last } = segmentWindow(eye.z);
    const start = first * SEGMENT_LENGTH;
    const offPisteX = Math.round(eye.x / LOOSE_SNOW_TILE) * LOOSE_SNOW_TILE;
    if (planner.current?.first !== first) {
      planner.current = {
        first,
        plan: rowPlanner(start, start + WINDOW_LENGTH, planner.current?.plan),
      };
    }
    const eyeRow = Math.round(eye.z);
    const pisteAt = `${first}:${eyeRow}`;
    const offPisteAt = `${pisteAt}:${offPisteX}`;
    const rows =
      laidPiste.current !== pisteAt || laidOffPiste.current !== offPisteAt
        ? planner.current.plan.rows(eyeRow)
        : null;
    if (rows && laidPiste.current !== pisteAt) {
      laidPiste.current = pisteAt;
      layStrip(ground.piste, PISTE_STRIP, rows);
    }
    if (rows && laidOffPiste.current !== offPisteAt) {
      laidOffPiste.current = offPisteAt;
      layStrip(ground.offPiste, offPisteStrip(offPisteX), rows);
    }
    const band = nearBandStart(eye.z, rider.current.z);
    const downhill = eye.z <= rider.current.z;
    const shown = `${first}:${band}:${downhill}`;
    if (shownWindow.current !== shown) {
      shownWindow.current = shown;
      const items = gather(first, last, band, downhill);
      const m = meshes.current;
      const near = splitForest(items.pines);
      const far = splitForest(items.farPines);
      nearCrowns.current = {
        spruces: near.sprucePines.map(crownSpot),
        larches: near.larchPines.map(crownSpot),
      };
      place(m.spruces, near.spruces);
      place(m.larches, near.larches);
      place(m.spruceShadows, near.spruces);
      place(m.larchShadows, near.larches);
      place(m.farSpruces, far.spruces);
      place(m.farLarches, far.larches);
      place(m.rocks, items.rocks);
      fill(attributes.nearLoad, near.snowLoads);
      fill(attributes.farLoad, far.snowLoads);
      place(m.poles, items.poles);
      place(
        m.nets,
        items.nets.map((net) => ({ ...net, size: [1, 1, net.length / NET_SECTION_LENGTH] })),
      );
      place(m.kickers, items.kickers, KICKER_SIZE);
      place(
        m.boxes,
        items.rails.filter((rail) => rail.kind === 'box'),
      );
      place(
        m.rails,
        items.rails.filter((rail) => rail.kind === 'rail'),
      );
    }
    fadeCrowns(attributes.spruceFade, nearCrowns.current.spruces, eye, rider.current);
    fadeCrowns(attributes.larchFade, nearCrowns.current.larches, eye, rider.current);
  });

  const bind = (layer: Layer) => (index: number) => (mesh: InstancedMesh | null) => {
    meshes.current[layer][index] = mesh;
  };

  return (
    <>
      <mesh geometry={ground.offPiste} receiveShadow material={snow.offPiste} />
      <mesh geometry={ground.piste} receiveShadow material={glints ? snow.glinting : snow.piste} />
      <PropLayer
        parts={props.spruce}
        count={MAX_NEAR_PINES}
        bind={bind('spruces')}
        castShadow={false}
      />
      <PropLayer
        parts={props.larch}
        count={MAX_NEAR_PINES}
        bind={bind('larches')}
        castShadow={false}
      />
      <PropLayer
        parts={props.spruceShadow}
        count={MAX_NEAR_PINES}
        bind={bind('spruceShadows')}
        shadowOnly
      />
      <PropLayer
        parts={props.farLarch}
        count={MAX_NEAR_PINES}
        bind={bind('larchShadows')}
        shadowOnly
      />
      <PropLayer
        parts={props.farSpruce}
        count={MAX_PINES}
        bind={bind('farSpruces')}
        castShadow={false}
      />
      <PropLayer
        parts={props.farLarch}
        count={MAX_PINES}
        bind={bind('farLarches')}
        castShadow={false}
      />
      <PropLayer
        parts={props.rock}
        count={MAX_ROCKS}
        bind={bind('rocks')}
        castShadow={false}
        receiveShadow
      />
      <PropLayer parts={props.pole} count={MAX_POLES} bind={bind('poles')} />
      <PropLayer parts={props.net} count={MAX_NET_SECTIONS} bind={bind('nets')} />
      <PropLayer
        parts={props.kicker}
        count={WINDOW_SEGMENTS}
        bind={bind('kickers')}
        receiveShadow
      />
      <PropLayer parts={props.box} count={WINDOW_SEGMENTS} bind={bind('boxes')} />
      <PropLayer parts={props.rail} count={WINDOW_SEGMENTS} bind={bind('rails')} />
    </>
  );
}

useGLTF.preload(PROPS_URL);

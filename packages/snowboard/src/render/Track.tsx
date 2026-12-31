import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Mesh,
  type Object3D,
} from 'three';

import {
  createTrack,
  recordTrack,
  TRACK_POINTS,
  type TrackInput,
  type Track as TrackState,
  trackStrip,
} from '../core/track.ts';

const TRAIL_NAME = 'snow-trail';
const CAPACITY = 1024;
const GROOVE_COLOUR = new Color('#8f9fbd');
const LIP_COLOUR = new Color('#ffffff');

function dynamic(attribute: BufferAttribute): BufferAttribute {
  return attribute.setUsage(DynamicDrawUsage);
}

function stripGeometry(track: TrackState) {
  const geometry = new BufferGeometry();
  const positions = dynamic(new BufferAttribute(track.positions, 3));
  const colours = dynamic(new BufferAttribute(new Float32Array(CAPACITY * TRACK_POINTS * 4), 4));
  const index = dynamic(new BufferAttribute(track.indices, 1));
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colours);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  return { geometry, positions, colours, index };
}

function upload(attribute: BufferAttribute, count: number) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count);
  attribute.needsUpdate = true;
}

const shade = new Color();
const laidVertices = new WeakMap<BufferGeometry, number>();

export function trailVertices(scene: Object3D): number {
  const trail = scene.getObjectByName(TRAIL_NAME);
  return trail instanceof Mesh ? (laidVertices.get(trail.geometry) ?? 0) : 0;
}

type Props = { feed: RefObject<TrackInput>; seconds: number };

export function Track({ feed, seconds }: Props) {
  const track = useMemo(() => createTrack(CAPACITY), []);
  const strip = useMemo(() => stripGeometry(track), [track]);
  useEffect(() => () => strip.geometry.dispose(), [strip]);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    recordTrack(track, feed.current, now, seconds);
    const laid = trackStrip(track, now, seconds);
    const { colours } = strip;
    for (let v = 0; v < laid.alphas.length; v++) {
      shade.copy(GROOVE_COLOUR).lerp(LIP_COLOUR, laid.shades[v] ?? 0);
      colours.setXYZW(v, shade.r, shade.g, shade.b, laid.alphas[v] ?? 0);
    }
    upload(strip.positions, laid.positions.length);
    upload(colours, laid.alphas.length * 4);
    upload(strip.index, laid.indices.length);
    strip.geometry.setDrawRange(0, laid.indices.length);
    laidVertices.set(strip.geometry, laid.alphas.length);
  });

  return (
    <mesh name={TRAIL_NAME} geometry={strip.geometry} frustumCulled={false}>
      <meshBasicMaterial
        vertexColors
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
      />
    </mesh>
  );
}

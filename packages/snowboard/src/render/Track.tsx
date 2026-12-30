import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage } from 'three';

import {
  createTrack,
  recordTrack,
  stripIndices,
  TRACK_POINTS,
  type TrackInput,
  trackStrip,
} from '../core/track.ts';

const CAPACITY = 1024;
const GROOVE_COLOUR = new Color('#8f9fbd');
const LIP_COLOUR = new Color('#ffffff');

function stripGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions = new BufferAttribute(new Float32Array(CAPACITY * TRACK_POINTS * 3), 3);
  const colours = new BufferAttribute(new Float32Array(CAPACITY * TRACK_POINTS * 4), 4);
  positions.setUsage(DynamicDrawUsage);
  colours.setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colours);
  const index = new BufferAttribute(new Uint16Array((CAPACITY - 1) * (TRACK_POINTS - 1) * 6), 1);
  index.setUsage(DynamicDrawUsage);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  return geometry;
}

const shade = new Color();

type Props = { feed: RefObject<TrackInput>; seconds: number };

export function Track({ feed, seconds }: Props) {
  const track = useMemo(createTrack, []);
  const geometry = useMemo(stripGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    recordTrack(track, feed.current, now, seconds);
    const strip = trackStrip(track, now, seconds);
    const total = strip.alphas.length / TRACK_POINTS;
    const count = Math.min(total, CAPACITY);
    const positions = geometry.getAttribute('position');
    const colours = geometry.getAttribute('color');
    const index = geometry.getIndex();
    const ready = positions instanceof BufferAttribute && colours instanceof BufferAttribute;
    if (!ready || !index) return;
    const first = total - count;
    const firstVertex = first * TRACK_POINTS;
    positions.array.set(
      strip.positions.subarray(firstVertex * 3, (firstVertex + count * TRACK_POINTS) * 3),
    );
    for (let v = 0; v < count * TRACK_POINTS; v++) {
      shade.copy(GROOVE_COLOUR).lerp(LIP_COLOUR, strip.shades[firstVertex + v] ?? 0);
      colours.setXYZW(v, shade.r, shade.g, shade.b, strip.alphas[firstVertex + v] ?? 0);
    }
    const indices = stripIndices(strip.joins, first);
    index.array.set(indices);
    positions.needsUpdate = true;
    colours.needsUpdate = true;
    index.needsUpdate = true;
    geometry.setDrawRange(0, indices.length);
  });

  return (
    <mesh geometry={geometry} frustumCulled={false}>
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

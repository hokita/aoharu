import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage } from 'three';

import { createTrack, recordTrack, type TrackInput, trackStrip } from '../core/track.ts';

const CAPACITY = 512;
const GROOVE_COLOUR = new Color('#8f9fbd');

function stripGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions = new BufferAttribute(new Float32Array(CAPACITY * 6), 3);
  const colours = new BufferAttribute(new Float32Array(CAPACITY * 8), 4);
  positions.setUsage(DynamicDrawUsage);
  colours.setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('color', colours);
  const index = new BufferAttribute(new Uint16Array((CAPACITY - 1) * 6), 1);
  index.setUsage(DynamicDrawUsage);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  return geometry;
}

export function Track({ feed }: { feed: RefObject<TrackInput> }) {
  const track = useMemo(createTrack, []);
  const geometry = useMemo(stripGeometry, []);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime;
    recordTrack(track, feed.current, now);
    const strip = trackStrip(track, now);
    const count = Math.min(strip.alphas.length / 2, CAPACITY);
    const positions = geometry.getAttribute('position');
    const colours = geometry.getAttribute('color');
    const index = geometry.getIndex();
    const ready = positions instanceof BufferAttribute && colours instanceof BufferAttribute;
    if (!ready || !index) return;
    const first = strip.alphas.length / 2 - count;
    positions.array.set(strip.positions.subarray(first * 6, (first + count) * 6));
    for (let v = 0; v < count * 2; v++) {
      colours.setXYZW(
        v,
        GROOVE_COLOUR.r,
        GROOVE_COLOUR.g,
        GROOVE_COLOUR.b,
        strip.alphas[first * 2 + v] ?? 0,
      );
    }
    let triangles = 0;
    for (const join of strip.joins) {
      if (join < first) continue;
      const a = (join - first) * 2;
      index.array.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], triangles);
      triangles += 6;
    }
    positions.needsUpdate = true;
    colours.needsUpdate = true;
    index.needsUpdate = true;
    geometry.setDrawRange(0, triangles);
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

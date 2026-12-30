import { type Ref, useMemo } from 'react';
import { CanvasTexture, type Mesh } from 'three';

const BLOB_SIZE = 1.6;
const BLOB_LIFT = 0.02;

function blobTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  const gradient = context.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, 'rgba(40,50,90,0.45)');
  gradient.addColorStop(1, 'rgba(40,50,90,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return new CanvasTexture(canvas);
}

export function BlobShadow({ ref }: { ref: Ref<Mesh> }) {
  const texture = useMemo(blobTexture, []);
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position-y={BLOB_LIFT} scale={[1.6, 1, 1]}>
      <planeGeometry args={[BLOB_SIZE, BLOB_SIZE * 0.6]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

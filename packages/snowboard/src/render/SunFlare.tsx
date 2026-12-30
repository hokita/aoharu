import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CanvasTexture, Color, SRGBColorSpace } from 'three';
import { Lensflare, LensflareElement } from 'three/examples/jsm/objects/Lensflare.js';

import { SKY, SUN_DIRECTION } from '../core/sky.ts';

const SUN_DISTANCE = 180;
const GHOSTS = [
  { size: 70, distance: 0.45, colour: '#ffd9a8' },
  { size: 110, distance: 0.7, colour: '#bcd4ff' },
  { size: 50, distance: 0.95, colour: '#ffe9c9' },
];

function radialTexture(size: number, stops: [number, string][]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  const half = size / 2;
  const gradient = context.createRadialGradient(half, half, 0, half, half, half);
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function sunFlare(): Lensflare {
  const core = radialTexture(256, [
    [0, 'rgba(255,250,235,1)'],
    [0.12, 'rgba(255,236,200,0.9)'],
    [0.4, 'rgba(255,210,150,0.25)'],
    [1, 'rgba(255,200,140,0)'],
  ]);
  const ghost = radialTexture(64, [
    [0, 'rgba(255,255,255,0.18)'],
    [0.7, 'rgba(255,255,255,0.06)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  const flare = new Lensflare();
  flare.addElement(new LensflareElement(core, 420, 0, new Color(SKY.glow)));
  for (const { size, distance, colour } of GHOSTS) {
    flare.addElement(new LensflareElement(ghost, size, distance, new Color(colour)));
  }
  return flare;
}

export function SunFlare() {
  const flare = useMemo(sunFlare, []);
  useEffect(() => () => flare.dispose(), [flare]);

  useFrame(({ camera }) => {
    flare.position.set(
      camera.position.x + SUN_DIRECTION.x * SUN_DISTANCE,
      camera.position.y + SUN_DIRECTION.y * SUN_DISTANCE,
      camera.position.z + SUN_DIRECTION.z * SUN_DISTANCE,
    );
  });

  return <primitive object={flare} />;
}

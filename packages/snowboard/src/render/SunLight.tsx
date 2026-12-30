import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { type DirectionalLight, Vector3 } from 'three';

import { SHADOW_HALF_SIZE, SHADOW_ONLY_LAYER, shadowFrame } from '../core/shadow.ts';
import { SKY } from '../core/sky.ts';

const FOCUS_AHEAD = 5;
const SHADOW_NEAR = 1;
const SHADOW_FAR = 90;
const SUN_INTENSITY = 2.6;

type Props = { shadows: boolean; mapSize: number };

const forward = new Vector3();

export function SunLight({ shadows, mapSize }: Props) {
  const light = useRef<DirectionalLight>(null);

  useEffect(() => {
    light.current?.shadow.camera.layers.enable(SHADOW_ONLY_LAYER);
  });

  useFrame(({ camera }) => {
    const sun = light.current;
    if (!sun) return;
    camera.getWorldDirection(forward);
    const focus = camera.position.clone().addScaledVector(forward, FOCUS_AHEAD);
    const frame = shadowFrame(focus, mapSize);
    sun.position.set(frame.light.x, frame.light.y, frame.light.z);
    sun.target.position.set(frame.target.x, frame.target.y, frame.target.z);
    sun.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      key={`${shadows}-${mapSize}`}
      ref={light}
      color={SKY.sunlight}
      intensity={SUN_INTENSITY}
      castShadow={shadows}
      shadow-mapSize={[mapSize, mapSize]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
      shadow-camera-left={-SHADOW_HALF_SIZE}
      shadow-camera-right={SHADOW_HALF_SIZE}
      shadow-camera-top={SHADOW_HALF_SIZE}
      shadow-camera-bottom={-SHADOW_HALF_SIZE}
      shadow-camera-near={SHADOW_NEAR}
      shadow-camera-far={SHADOW_FAR}
    />
  );
}

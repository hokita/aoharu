import { OrbitControls, PerformanceMonitor, useProgress } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useState } from 'react';

import { cameraDistance } from '../core/framing.ts';
import { initialTier, lowerTier, TIERS, type Tier } from '../core/quality.ts';
import { type FrameSample, FrameStats } from './FrameStats.tsx';
import { LoadFailed } from './LoadFailed.tsx';
import { Rider } from './Rider.tsx';
import { SLOPE_RADIANS, Slope } from './Slope.tsx';

const SKY = '#bcd6ea';
const FOV_DEGREES = 38;
const VIEW_DIRECTION: [number, number, number] = [0.28, 0.16, 0.95];
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

function startingCamera(): [number, number, number] {
  const distance = cameraDistance(window.innerWidth / window.innerHeight, FOV_DEGREES);
  const [x, y, z] = VIEW_DIRECTION;
  const length = Math.hypot(x, y, z);
  return [(x / length) * distance, 0.8 + (y / length) * distance, (z / length) * distance];
}

function Loading() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="status" role="status">
      <p>キャラクターを読み込み中… {Math.round(progress)}%</p>
    </div>
  );
}

function Stats({ sample, tier }: { sample: FrameSample | null; tier: Tier }) {
  if (!sample) return null;
  const triangles = (sample.triangles / 1000).toFixed(1);
  return (
    <p className="stats">
      {sample.fps} fps · {sample.calls} draws · {triangles}k tris · {tier}
    </p>
  );
}

export function ViewerPage() {
  const [tier, setTier] = useState<Tier>(() => initialTier({ coarsePointer: coarsePointer() }));
  const [sample, setSample] = useState<FrameSample | null>(null);
  const settings = TIERS[tier];

  return (
    <LoadFailed>
      <div className="stage">
        <Canvas
          shadows
          dpr={[1, settings.pixelRatio]}
          camera={{ position: startingCamera(), fov: FOV_DEGREES }}
          aria-label="キャラクタービューア。ドラッグで回転"
        >
          <color attach="background" args={[SKY]} />
          <fog attach="fog" args={[SKY, 14, 45]} />
          <hemisphereLight args={['#f4f8ff', '#9fb6ca', 1.6]} />
          <directionalLight
            key={tier}
            castShadow
            position={[2.5, 6, 3.5]}
            intensity={2.4}
            shadow-mapSize={[settings.shadowMapSize, settings.shadowMapSize]}
            shadow-camera-left={-2}
            shadow-camera-right={2}
            shadow-camera-top={2}
            shadow-camera-bottom={-2}
            shadow-bias={-0.0005}
          />
          <Suspense fallback={null}>
            <group rotation-x={SLOPE_RADIANS}>
              <Rider outline={settings.outline} />
            </group>
          </Suspense>
          <Slope />
          <OrbitControls
            target={[0, 0.8, 0]}
            autoRotate={!reducedMotion()}
            autoRotateSpeed={1.2}
            enablePan={false}
            minDistance={1.6}
            maxDistance={8}
            maxPolarAngle={1.45}
          />
          <PerformanceMonitor onDecline={() => setTier(lowerTier)} />
          <FrameStats onSample={setSample} />
        </Canvas>
        <Stats sample={sample} tier={tier} />
        <Loading />
      </div>
    </LoadFailed>
  );
}

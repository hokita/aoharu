import { OrbitControls, PerformanceMonitor, useProgress } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { type ComponentRef, Suspense, useCallback, useMemo, useRef, useState } from 'react';

import { type ClipName, clipFinished, requestClip, startClips } from '../core/clips.ts';
import { cameraDistance } from '../core/framing.ts';
import { autoRotates, type FocusPart, focusChoices, ORBIT } from '../core/inspect.ts';
import { initialTier, lowerTier, TIERS, type Tier } from '../core/quality.ts';
import { riderSource } from '../debug/flags.ts';
import { ClipBar } from './ClipBar.tsx';
import { Focus, type FocusRequest } from './Focus.tsx';
import { FocusBar } from './FocusBar.tsx';
import { type FrameSample, FrameStats } from './FrameStats.tsx';
import { LoadFailed } from './LoadFailed.tsx';
import { MeshyRider } from './MeshyRider.tsx';
import { Rider } from './Rider.tsx';
import { SLOPE_RADIANS, Slope } from './Slope.tsx';

const SKY = '#bcd6ea';
const FOV_DEGREES = 38;
const VIEW_DIRECTION: [number, number, number] = [0.28, 0.16, 0.95];
const ORBIT_TARGET: [number, number, number] = [0, 0.8, 0];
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
  const [clips, setClips] = useState(startClips);
  const [touched, setTouched] = useState(false);
  const [sheet, setSheet] = useState(false);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const meshy = riderSource(window.location.search) === 'meshy';
  const [focus, setFocus] = useState<FocusRequest>({ part: 'body', asked: 0 });
  const home = useMemo(() => {
    const [x, y, z] = startingCamera();
    const [tx, ty, tz] = ORBIT_TARGET;
    return { target: { x: tx, y: ty, z: tz }, position: { x, y, z } };
  }, []);
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => setReady(true), []);
  const focusOn = useCallback((part: FocusPart) => {
    setTouched(true);
    setFocus((request) => ({ part, asked: request.asked + 1 }));
  }, []);
  const settings = TIERS[tier];
  const pick = useCallback((clip: ClipName) => setClips((state) => requestClip(state, clip)), []);
  const finished = useCallback(
    (clip: ClipName) => setClips((state) => clipFinished(state, clip)),
    [],
  );

  return (
    <LoadFailed>
      <div className={sheet ? 'viewer with-sheet' : 'viewer'}>
        {sheet && (
          <figure className="sheet">
            <img
              src={`${import.meta.env.BASE_URL}reference/design-sheet.webp`}
              alt="デザイン画:正面、横、背面、ポーズとボード"
            />
          </figure>
        )}
        <div className="stage">
          <Canvas
            shadows
            dpr={[1, settings.pixelRatio]}
            camera={{ position: startingCamera(), fov: FOV_DEGREES }}
            aria-label="キャラクタービューア。1本指で回転、2本指でズーム"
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
                {meshy ? (
                  <MeshyRider state={clips} onFinished={finished} />
                ) : (
                  <Rider outline={settings.outline} />
                )}
              </group>
              <Focus request={focus} controls={controls} home={home} onReady={markReady} />
            </Suspense>
            <Slope />
            <OrbitControls
              ref={controls}
              autoRotate={autoRotates({ reducedMotion: reducedMotion(), touched })}
              autoRotateSpeed={1.2}
              enablePan={false}
              enableDamping={false}
              minDistance={ORBIT.minDistance}
              maxDistance={ORBIT.maxDistance}
              maxPolarAngle={ORBIT.maxPolarAngle}
              onStart={() => setTouched(true)}
            />
            <PerformanceMonitor onDecline={() => setTier(lowerTier)} />
            <FrameStats onSample={setSample} />
          </Canvas>
          <Stats sample={sample} tier={tier} />
          {meshy && <ClipBar active={clips.clip} onPick={pick} />}
          <FocusBar
            parts={focusChoices({ meshy, ready })}
            active={focus.part}
            onFocus={focusOn}
            sheet={sheet}
            onSheet={() => setSheet((shown) => !shown)}
          />
          <Loading />
        </div>
      </div>
    </LoadFailed>
  );
}

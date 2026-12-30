import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { lazy, Suspense, useCallback, useRef, useState } from 'react';

import { startClips } from '../core/clips.ts';
import { FOG_FAR } from '../core/course.ts';
import { initialTier, lowerTier, TIERS, type Tier, watchesFrames } from '../core/quality.ts';
import { replayInput } from '../core/replay.ts';
import type { Phase } from '../core/run.ts';
import { SKY, SUN_DIRECTION } from '../core/sky.ts';
import { createStepClock, type FrameSample } from '../core/stepClock.ts';
import { replaySeconds } from '../debug/flags.ts';
import { CameraLens } from './CameraLens.tsx';
import { FrameStats } from './FrameStats.tsx';
import { GameScene } from './GameScene.tsx';
import { LoadFailed } from './LoadFailed.tsx';
import { Loading, Stats } from './Overlay.tsx';
import { ReplayDriver } from './ReplayDriver.tsx';
import { Sky } from './Sky.tsx';
import { SunFlare } from './SunFlare.tsx';
import { TouchControls } from './TouchControls.tsx';
import { useInputFrame } from './useInputFrame.ts';

const physicsChunk = import('./PhysicsGame.tsx');
const PhysicsGame = lazy(() => physicsChunk);

const FOG_NEAR = 40;
const SUN_LIGHT_DISTANCE = 60;
const SUN_POSITION: [number, number, number] = [
  SUN_DIRECTION.x * SUN_LIGHT_DISTANCE,
  SUN_DIRECTION.y * SUN_LIGHT_DISTANCE,
  SUN_DIRECTION.z * SUN_LIGHT_DISTANCE,
];
const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

function ReadyHint() {
  const touch = coarsePointer();
  return (
    <div className="hint">
      <p>{touch ? 'スティックかJUMPでスタート' : 'スペースでスタート'}</p>
      <p>
        {touch
          ? '左右にドラッグで曲がる・指を止めて離すとジャンプ'
          : '← → で曲がる・スペースを押して離すとジャンプ'}
      </p>
    </div>
  );
}

const seconds = () => performance.now() / 1000;

function QualityWatch({
  physicsReadyAt,
  onDecline,
}: {
  physicsReadyAt: number | null;
  onDecline: () => void;
}) {
  const [watching, setWatching] = useState(false);
  useFrame(() => {
    if (!watching && watchesFrames({ physicsReadyAt, now: seconds() })) setWatching(true);
  });
  return watching ? <PerformanceMonitor onDecline={onDecline} /> : null;
}

export function GamePage() {
  const hud = useRef<HTMLParagraphElement>(null);
  const input = useInputFrame();
  const [replay] = useState(() => replaySeconds(window.location.search));
  const [replayDriven] = useState(replayInput);
  const [replayDone, setReplayDone] = useState(false);
  const finishReplay = useCallback(() => setReplayDone(true), []);
  const [tier, setTier] = useState<Tier>(() => initialTier({ coarsePointer: coarsePointer() }));
  const [sample, setSample] = useState<FrameSample | null>(null);
  const [clips, setClips] = useState(startClips);
  const [phase, setPhase] = useState<Phase>('ready');
  const scene = {
    input: replay === null ? input : replayDriven,
    clips,
    onClips: setClips,
    phase,
    onPhase: setPhase,
    hud,
  };
  const settings = TIERS[tier];
  const [clock] = useState(createStepClock);
  const [physicsReadyAt, setPhysicsReadyAt] = useState<number | null>(null);
  const markReady = useCallback(() => setPhysicsReadyAt(seconds()), []);
  const decline = useCallback(() => setTier(lowerTier), []);

  return (
    <LoadFailed>
      <div
        className="stage"
        data-replay={replay === null ? undefined : replayDone ? 'done' : 'running'}
      >
        <Canvas
          frameloop={replay === null ? 'always' : 'never'}
          shadows
          dpr={[1, settings.pixelRatio]}
          camera={{ near: 0.1, far: 200 }}
          aria-label="スノーボード"
        >
          <color attach="background" args={[SKY.horizon]} />
          <fog attach="fog" args={[SKY.horizon, FOG_NEAR, FOG_FAR]} />
          <hemisphereLight args={['#dbe6ff', SKY.snowBounce, 1.5]} />
          <directionalLight position={SUN_POSITION} color={SKY.sunlight} intensity={2.6} />
          <CameraLens />
          <Sky />
          {settings.flare && <SunFlare />}
          <Suspense fallback={null}>
            <Suspense fallback={<GameScene {...scene} step={null} />}>
              <PhysicsGame {...scene} onReady={markReady} clock={clock} />
            </Suspense>
          </Suspense>
          {replay === null ? (
            <QualityWatch physicsReadyAt={physicsReadyAt} onDecline={decline} />
          ) : (
            <ReplayDriver seconds={replay} ready={physicsReadyAt !== null} onDone={finishReplay} />
          )}
          <FrameStats onSample={setSample} clock={clock} />
        </Canvas>
        <p className="hud" ref={hud} aria-live="off" />
        {replay === null && <Stats sample={sample} tier={tier} corner="right" />}
        <TouchControls input={input} />
        {phase === 'ready' && <ReadyHint />}
        <Loading />
      </div>
    </LoadFailed>
  );
}

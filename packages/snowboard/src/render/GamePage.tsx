import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { lazy, Suspense, useRef, useState } from 'react';

import { startClips } from '../core/clips.ts';
import { FOG_FAR } from '../core/course.ts';
import { initialTier, lowerTier, TIERS, type Tier } from '../core/quality.ts';
import type { Phase } from '../core/run.ts';
import { type FrameSample, FrameStats } from './FrameStats.tsx';
import { GameScene } from './GameScene.tsx';
import { LoadFailed } from './LoadFailed.tsx';
import { Loading, Stats } from './Overlay.tsx';
import { TouchControls } from './TouchControls.tsx';
import { useInputFrame } from './useInputFrame.ts';

const PhysicsGame = lazy(() => import('./PhysicsGame.tsx'));

const SKY = '#bcd6ea';
const FOV_DEGREES = 55;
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

export function GamePage() {
  const hud = useRef<HTMLParagraphElement>(null);
  const input = useInputFrame();
  const [tier, setTier] = useState<Tier>(() => initialTier({ coarsePointer: coarsePointer() }));
  const [sample, setSample] = useState<FrameSample | null>(null);
  const [clips, setClips] = useState(startClips);
  const [phase, setPhase] = useState<Phase>('ready');
  const scene = { input, clips, onClips: setClips, phase, onPhase: setPhase, hud };
  const settings = TIERS[tier];

  return (
    <LoadFailed>
      <div className="stage">
        <Canvas
          shadows
          dpr={[1, settings.pixelRatio]}
          camera={{ fov: FOV_DEGREES, near: 0.1, far: 200 }}
          aria-label="スノーボード"
        >
          <color attach="background" args={[SKY]} />
          <fog attach="fog" args={[SKY, 30, FOG_FAR]} />
          <hemisphereLight args={['#f4f8ff', '#9fb6ca', 1.6]} />
          <directionalLight position={[6, 10, -4]} intensity={2.4} />
          <Suspense fallback={null}>
            <Suspense fallback={<GameScene {...scene} step={null} />}>
              <PhysicsGame {...scene} />
            </Suspense>
          </Suspense>
          <PerformanceMonitor onDecline={() => setTier(lowerTier)} />
          <FrameStats onSample={setSample} />
        </Canvas>
        <p className="hud" ref={hud} aria-live="off" />
        <Stats sample={sample} tier={tier} corner="right" />
        <TouchControls input={input} />
        {phase === 'ready' && <ReadyHint />}
        <Loading />
      </div>
    </LoadFailed>
  );
}

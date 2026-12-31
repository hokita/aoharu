import { Canvas, useFrame } from '@react-three/fiber';
import { lazy, type RefObject, Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { isSilent, VOLUME_STEPS } from '../audio/settings.ts';
import { benchPlan, passSettings } from '../core/benchPlan.ts';
import { startClips } from '../core/clips.ts';
import { createFrameJournal } from '../core/frameJournal.ts';
import { menuKey } from '../core/menuKeys.ts';
import {
  initialTier,
  restartTierWatch,
  startTierWatch,
  TIERS,
  type Tier,
  type TierWatch,
  watchesFrames,
  watchFrame,
} from '../core/quality.ts';
import { replayInput } from '../core/replay.ts';
import { clipFor, type Phase, startRun } from '../core/run.ts';
import { SKY } from '../core/sky.ts';
import { createStepClock, type FrameSample, nextRunStart } from '../core/stepClock.ts';
import { TITLE } from '../core/title.ts';
import { forcedTier, replaySeconds, showsStats } from '../debug/flags.ts';
import { BenchCard } from './BenchCard.tsx';
import { BenchDriver } from './BenchDriver.tsx';
import { FrameStats } from './FrameStats.tsx';
import { GameScene } from './GameScene.tsx';
import { Hud } from './Hud.tsx';
import { LoadFailed } from './LoadFailed.tsx';
import { BuildLabel, Loading, Stats } from './Overlay.tsx';
import { PauseMenu } from './PauseMenu.tsx';
import { ReadyHint } from './ReadyHint.tsx';
import { ReplayDriver } from './ReplayDriver.tsx';
import { Sky } from './Sky.tsx';
import { SunFlare } from './SunFlare.tsx';
import { SunLight } from './SunLight.tsx';
import { FOG_DENSITY, installSkyFog } from './skyFog.ts';
import { TextureCap } from './TextureCap.tsx';
import { TouchControls } from './TouchControls.tsx';
import { useBench } from './useBench.ts';
import { useInputFrame } from './useInputFrame.ts';
import { useMusic } from './useMusic.ts';

installSkyFog();

const physicsChunk = import('./PhysicsGame.tsx');
const PhysicsGame = lazy(() => physicsChunk);

const coarsePointer = () => window.matchMedia('(pointer: coarse)').matches;

const seconds = () => performance.now() / 1000;

function QualityWatch({
  physicsReadyAt,
  watch,
  onTier,
}: {
  physicsReadyAt: number | null;
  watch: RefObject<TierWatch>;
  onTier: (tier: Tier) => void;
}) {
  useFrame((_, delta) => {
    if (!watchesFrames({ physicsReadyAt, now: seconds() })) return;
    const before = watch.current.tier;
    watch.current = watchFrame(watch.current, delta);
    if (watch.current.tier !== before) onTier(watch.current.tier);
  });
  return null;
}

function startingTier(): Tier {
  return forcedTier(window.location.search) ?? initialTier({ coarsePointer: coarsePointer() });
}

export function GamePage() {
  const hud = useRef<HTMLSpanElement>(null);
  const speed = useRef(0);
  const score = useRef<HTMLParagraphElement>(null);
  const points = useRef(0);
  const trick = useRef<HTMLParagraphElement>(null);
  const balance = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [restarts, setRestarts] = useState(0);
  const charge = useRef<HTMLButtonElement>(null);
  const input = useInputFrame();
  const [replay] = useState(() => replaySeconds(window.location.search));
  const [replayDriven] = useState(replayInput);
  const [replayDone, setReplayDone] = useState(false);
  const finishReplay = useCallback(() => setReplayDone(true), []);
  const [benching] = useState(() => benchPlan(window.location.search) !== null);
  const [pinnedTier] = useState(() => forcedTier(window.location.search) !== null || benching);
  const [stats] = useState(() => showsStats(window.location.search));
  const [tier, setTier] = useState<Tier>(startingTier);
  const tierWatch = useRef(startTierWatch(tier));
  const [sample, setSample] = useState<FrameSample | null>(null);
  const [clips, setClips] = useState(() => startClips(clipFor(startRun())));
  const [phase, setPhase] = useState<Phase>('ready');
  const [journal] = useState(() => (stats ? createFrameJournal() : undefined));
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const playerRide = replay === null && !benching;
  const music = useMusic({ enabled: playerRide, phase, paused, speed });
  const silent = isSilent(music.settings);
  const { toggleMute } = music;
  const [clock] = useState(createStepClock);
  const [physicsReadyAt, setPhysicsReadyAt] = useState<number | null>(null);
  const markReady = useCallback(() => setPhysicsReadyAt(seconds()), []);
  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);
  const quit = useCallback((href: string) => window.location.assign(href), []);
  const restart = useCallback(() => {
    setPaused(false);
    setRestarts((count) => count + 1);
    tierWatch.current = restartTierWatch(tierWatch.current);
    clock.restart();
  }, [clock]);

  const bench = useBench(window.location.search, restart);
  const settings = passSettings(TIERS[tier], bench.pass?.off ?? null, window.devicePixelRatio);
  const scene = {
    onHear: music.hear,
    input: bench.plan ? bench.input : replay === null ? input : replayDriven,
    clips,
    onClips: setClips,
    phase,
    onPhase: setPhase,
    hud,
    speed,
    score,
    points,
    trick,
    balance,
    restarts,
    charge,
    blobShadow: !settings.shadows,
    glints: settings.glints,
    sprayPool: settings.sprayPool,
    riderLook: settings.rider,
    sprayStyle: { share: settings.sprayShare, plume: settings.plume },
    trackSeconds: settings.trackSeconds,
    journal,
  };

  const countedRestarts = useRef(restarts);
  useEffect(() => {
    const restarted = countedRestarts.current !== restarts;
    countedRestarts.current = restarts;
    setRunStartedAt((previous) => nextRunStart({ previous, phase, restarted, now: seconds() }));
  }, [phase, restarts]);

  useEffect(() => {
    if (!playerRide) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const action = menuKey(event.code);
      if (action === 'pause') setPaused((was) => !was);
      if (action === 'restart') restart();
      if (action === 'mute') toggleMute();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playerRide, restart, toggleMute]);

  const beginBench = bench.begin;
  useEffect(() => {
    if (physicsReadyAt !== null) beginBench();
  }, [physicsReadyAt, beginBench]);

  return (
    <LoadFailed>
      <div
        className="stage"
        data-replay={replay === null ? undefined : replayDone ? 'done' : 'running'}
      >
        <Canvas
          frameloop={replay === null && !paused && !bench.done ? 'always' : 'never'}
          shadows
          dpr={[Math.min(1, settings.pixelRatio), settings.pixelRatio]}
          camera={{ near: 0.1, far: 200 }}
          aria-label={TITLE}
        >
          <color attach="background" args={[SKY.horizon]} />
          {settings.fog && <fogExp2 attach="fog" args={[SKY.horizon, FOG_DENSITY]} />}
          <hemisphereLight args={['#b8c9f2', SKY.snowBounce, 1.25]} />
          <SunLight shadows={settings.shadows} mapSize={settings.shadowMapSize} />
          <TextureCap cap={settings.textureCap} />
          <Sky />
          {settings.flare && <SunFlare />}
          <Suspense fallback={null}>
            <Suspense fallback={<GameScene {...scene} step={null} />}>
              <PhysicsGame {...scene} onReady={markReady} clock={clock} />
            </Suspense>
          </Suspense>
          {bench.pass && !bench.done && (
            <BenchDriver
              key={bench.index}
              pass={bench.pass}
              ready={physicsReadyAt !== null && bench.begun}
              phase={phase}
              rideSeconds={bench.input.rideSeconds}
              onDone={bench.passDone}
            />
          )}
          {replay !== null && (
            <ReplayDriver seconds={replay} ready={physicsReadyAt !== null} onDone={finishReplay} />
          )}
          {replay === null && !pinnedTier && !paused && (
            <QualityWatch physicsReadyAt={physicsReadyAt} watch={tierWatch} onTier={setTier} />
          )}
          {stats && (
            <FrameStats
              onSample={setSample}
              clock={clock}
              run={{ startedAt: runStartedAt }}
              paused={paused}
              journal={journal}
            />
          )}
        </Canvas>
        <Hud
          speed={hud}
          score={score}
          trick={trick}
          balance={balance}
          grinding={phase === 'grind'}
          ready={phase === 'ready'}
          onPause={playerRide ? pause : null}
          music={playerRide ? { silent, onToggle: toggleMute } : null}
        />
        <BuildLabel />
        {stats && <Stats sample={sample} tier={tier} corner="right" />}
        <TouchControls input={input} charge={charge} phase={phase} />
        {phase === 'ready' && !paused && !bench.plan && <ReadyHint touch={coarsePointer()} />}
        {bench.plan && (
          <BenchCard
            plan={bench.plan}
            index={bench.index}
            results={bench.results}
            done={bench.done}
            tier={tier}
          />
        )}
        {paused && (
          <PauseMenu
            onResume={resume}
            onRestart={restart}
            onQuit={quit}
            points={() => points.current}
            volume={{
              step: silent ? 0 : Math.round(music.settings.volume * VOLUME_STEPS),
              onStep: music.setVolumeStep,
            }}
          />
        )}
        <Loading />
      </div>
    </LoadFailed>
  );
}

import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { type Group, Mesh } from 'three';
import type { TrickView } from '../audio/trickCues.ts';
import { isLongAir } from '../core/airCamera.ts';
import type { RiderLook } from '../core/benchPlan.ts';
import { type ClipState, easeCarve, jumpTimeScale, requestClip } from '../core/clips.ts';
import { groundHeight } from '../core/course.ts';
import { corkTilt, easeCork } from '../core/flip.ts';
import type { FrameJournal } from '../core/frameJournal.ts';
import { restartGame, startGame } from '../core/game.ts';
import { type LoopInput, type Stepper, startLoop, stepLoop } from '../core/gameLoop.ts';
import { spottedRiding } from '../core/gaze.ts';
import { riderClip } from '../core/grab.ts';
import { scoreLine, speedText, trickLine } from '../core/hud.ts';
import { chargeOf } from '../core/input.ts';
import { STEP_SECONDS } from '../core/loop.ts';
import { groundSpeed, type Vec3 } from '../core/ride.ts';
import type { Riding } from '../core/riderPose.ts';
import { easeLean, turnLean } from '../core/riderPose.ts';
import { isTouchdown, type Phase } from '../core/run.ts';
import { comboMultiplier, scoreTotal } from '../core/score.ts';
import { easeSkid, skidding, skidTarget } from '../core/skid.ts';
import { SLOPE_RADIANS } from '../core/slope.ts';
import type { SprayStyle } from '../core/spray.ts';
import type { TrackInput } from '../core/track.ts';
import {
  easePress,
  grindLean,
  pressPivot,
  riderLocal,
  riderYaw,
  shownFlip,
  shownRide,
  shownSpin,
  slideTurn,
} from '../core/view.ts';
import { BLOB_LIFT, BlobShadow } from './BlobShadow.tsx';
import { Course } from './Course.tsx';
import { chaseFollower } from './chaseFollower.ts';
import { corkRotation } from './corkRotation.ts';
import { MeshyRider } from './MeshyRider.tsx';
import { applyRiderLook, type RiderOriginals } from './riderLook.ts';
import { Spray, type SprayFeed } from './Spray.tsx';
import { withOwnShadowDepth } from './shadowDepth.ts';
import { Track } from './Track.tsx';
import { showTrick } from './trickFit.ts';

function showText(element: HTMLElement | null, text: string) {
  if (element && element.textContent !== text) element.textContent = text;
}

const ignoreFinished = () => {};
const SLOPE_PROBE = 0.1;
const FLIP_PIVOT_HEIGHT = 0.55;

type Props = {
  input: LoopInput;
  clips: ClipState;
  onClips: (next: ClipState) => void;
  phase: Phase;
  onPhase: (phase: Phase) => void;
  hud: RefObject<HTMLSpanElement | null>;
  speed: RefObject<number>;
  score: RefObject<HTMLParagraphElement | null>;
  points: RefObject<number>;
  trick: RefObject<HTMLParagraphElement | null>;
  balance: RefObject<HTMLDivElement | null>;
  restarts: number;
  charge: RefObject<HTMLElement | null>;
  step: Stepper | null;
  blobShadow: boolean;
  glints: boolean;
  sprayPool: number;
  riderLook: RiderLook;
  sprayStyle: SprayStyle;
  trackSeconds: number;
  journal?: FrameJournal;
  onHear?: (view: TrickView) => void;
};

export function GameScene({
  onHear,
  input,
  clips,
  onClips,
  phase,
  onPhase,
  hud,
  speed,
  score,
  points,
  trick,
  balance,
  restarts,
  charge,
  step,
  blobShadow,
  glints,
  sprayPool,
  riderLook,
  sprayStyle,
  trackSeconds,
  journal,
}: Props) {
  const rider = useRef<Group>(null);
  const flipPivot = useRef<Group>(null);
  const cork = useRef(0);
  const body = useRef<Group>(null);
  const turn = useRef(0);
  const skid = useRef(0);
  const press = useRef<Group>(null);
  const pressTilt = useRef<Group>(null);
  const pitch = useRef(0);
  const blob = useRef<Mesh>(null);
  const loop = useRef(startLoop(startGame()));
  const lean = useRef(0);
  const carve = useRef(0);
  const poseLean = useRef(0);
  const poseCarve = useRef(0);
  const riding = useRef<Riding>('regular');
  const jumpScale = useRef(1);
  const spinRate = useRef(0);
  const landingImpact = useRef(0);
  const [follow] = useState(chaseFollower);
  const shownRider = useRef<Vec3>({ x: 0, y: 0, z: 0 });
  const notedPhase = useRef(phase);

  useEffect(() => {
    rider.current?.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.castShadow = true;
      withOwnShadowDepth(node);
    });
  }, []);
  const riderOriginals = useRef<RiderOriginals>(new Map());
  useEffect(() => {
    if (rider.current) applyRiderLook(rider.current, riderLook, riderOriginals.current);
  }, [riderLook]);
  const spray = useRef<SprayFeed & TrackInput>({
    position: { x: 0, y: 0, z: 0 },
    heading: 0,
    speed: 0,
    edge: 0,
    grounded: false,
    skid: false,
    grinding: false,
    segment: 0,
    landing: null,
  });

  const handledRestarts = useRef(restarts);

  useFrame(({ camera }, delta) => {
    if (handledRestarts.current !== restarts) {
      handledRestarts.current = restarts;
      loop.current = startLoop(restartGame());
    }
    const next = stepLoop(loop.current, delta, step, input);
    loop.current = next.state;
    const state = next.state;
    const shown = shownRide(state.previous, state.current, next.alpha);
    const { x, y, z } = shown.position;
    shownRider.current = shown.position;
    rider.current?.position.set(x, y, z);
    const headingRate = (state.current.ride.heading - state.previous.ride.heading) / STEP_SECONDS;
    const grinding = state.current.grind;
    const target = grinding
      ? grindLean(grinding.balance)
      : turnLean(groundSpeed(shown.velocity), headingRate, !shown.air);
    lean.current = easeLean(lean.current, target, delta);
    turn.current = slideTurn(turn.current, grinding?.turn ?? null, delta);
    const spin = shownSpin(state.previous, state.current, next.alpha) + turn.current;
    const skids = skidding(state.current.intent.skid, state.current.run, state.current.ride.air);
    const stance = spottedRiding(spin, state.current.spin.rate);
    skid.current = easeSkid(skid.current, skidTarget(skids, stance), delta);
    const shownYaw = spin + skid.current;
    const facing = riderYaw(shown.heading + shownYaw);
    rider.current?.rotation.set(0, shown.heading, 0);
    cork.current = easeCork(
      cork.current,
      corkTilt(state.current.flip, state.current.spin.rate),
      delta,
    );
    const pitched = shownFlip(state.previous, state.current, next.alpha);
    if (flipPivot.current) corkRotation(pitched, cork.current, flipPivot.current.quaternion);
    body.current?.rotation.set(0, riderYaw(shownYaw), 0);
    const pressEnd = grinding?.press ?? state.current.press.end;
    pitch.current = easePress(pitch.current, pressEnd, delta);
    const pivot = pressPivot(pitch.current);
    press.current?.position.set(pivot, 0, 0);
    press.current?.rotation.set(0, 0, pitch.current);
    pressTilt.current?.position.set(-pivot, 0, 0);
    const rise = groundHeight(x, z + SLOPE_PROBE) - groundHeight(x, z - SLOPE_PROBE);
    blob.current?.position.set(x, groundHeight(x, z) + BLOB_LIFT, z);
    blob.current?.rotation.set(-Math.PI / 2 - Math.atan2(rise, 2 * SLOPE_PROBE), 0, facing);
    const { run, intent, ride, expectedAir } = state.current;
    follow(camera, shown, run.phase, isLongAir(run.phase, expectedAir), delta);

    carve.current = easeCarve(carve.current, intent.edge, delta);
    poseLean.current = riderLocal(lean.current, shownYaw);
    poseCarve.current = riderLocal(carve.current, shownYaw);
    spinRate.current = state.current.spin.rate;
    landingImpact.current = state.current.landingImpact;
    riding.current = stance;
    if (run.phase === 'air' && phase !== 'air') jumpScale.current = jumpTimeScale(ride.velocity.y);
    const feed = spray.current;
    feed.position = shown.position;
    feed.heading = shown.heading;
    feed.speed = groundSpeed(shown.velocity);
    feed.edge = carve.current;
    feed.grounded = !shown.air;
    feed.skid = state.current.intent.skid;
    feed.grinding = state.current.grind !== null;
    feed.segment = state.current.respawns;
    if (isTouchdown(run.phase) && !isTouchdown(phase)) feed.landing = state.current.landingImpact;
    const clip = riderClip(run, state.current.grab, pressEnd, skids);
    if (clip !== clips.clip) onClips(requestClip(clips, clip));
    if (run.phase !== phase) onPhase(run.phase);
    if (run.phase !== notedPhase.current) {
      notedPhase.current = run.phase;
      journal?.note(run.phase, performance.now());
    }
    speed.current = groundSpeed(ride.velocity);
    onHear?.({
      phase: run.phase,
      grab: state.current.grab.kind,
      grinding: state.current.grind !== null,
      speed: speed.current,
    });
    showText(hud.current, speedText(speed.current));
    points.current = scoreTotal(state.current.score);
    showText(score.current, scoreLine(points.current, comboMultiplier(state.current.score)));
    const grindName = grinding
      ? { kind: grinding.rail.kind, slide: grinding.slide, press: grinding.press }
      : null;
    showTrick(
      trick.current,
      trickLine(state.current.trick, {
        grab: state.current.grab,
        flip: state.current.flip,
        grind: grindName,
        press: state.current.press.end,
      }),
    );
    balance.current?.style.setProperty('--balance', (grinding?.balance ?? 0).toFixed(3));
    charge.current?.style.setProperty('--charge', chargeOf(state.current.input).toFixed(3));
  });

  return (
    <group rotation-x={SLOPE_RADIANS}>
      <group ref={rider}>
        <group ref={flipPivot} position-y={FLIP_PIVOT_HEIGHT}>
          <group ref={body} position-y={-FLIP_PIVOT_HEIGHT}>
            <group ref={press}>
              <group ref={pressTilt}>
                <MeshyRider
                  state={clips}
                  onFinished={ignoreFinished}
                  lean={poseLean}
                  carve={poseCarve}
                  riding={riding}
                  jumpScale={jumpScale}
                  spinRate={spinRate}
                  landingImpact={landingImpact}
                />
              </group>
            </group>
          </group>
        </group>
      </group>
      {blobShadow && <BlobShadow ref={blob} />}
      {trackSeconds > 0 && <Track key={restarts} feed={spray} seconds={trackSeconds} />}
      {sprayPool > 0 && <Spray key={sprayPool} feed={spray} pool={sprayPool} style={sprayStyle} />}
      <Course glints={glints} rider={shownRider} />
    </group>
  );
}

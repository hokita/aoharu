import type { ClipName } from './clips.ts';
import type { PressEnd } from './press.ts';
import type { Riding } from './riderPose.ts';
import { clipFor, type Run } from './run.ts';

export type GrabKind = 'indy' | 'melon' | 'nose' | 'tail';

type GrabButton = 'jump' | 'grab';
export type ScreenSide = 'left' | 'right';

export type GrabInput = {
  jump: boolean;
  grab: boolean;
  up: boolean;
  down: boolean;
  side: ScreenSide | null;
};

export type AirGrab = {
  kind: GrabKind | null;
  button: GrabButton | null;
  seconds: number;
  holding: boolean;
  blocked: boolean;
};

export const GRAB = {
  points: { indy: 150, melon: 150, nose: 200, tail: 200 } satisfies Record<GrabKind, number>,
  perSecond: 400,
  minSeconds: 0.2,
  heldAtTouchdownPay: 0.5,
};

const HEEL_SIDE: Record<Riding, ScreenSide> = { regular: 'left', switch: 'right' };

const CLIP: Record<GrabKind, ClipName> = {
  indy: 'grab_indy',
  melon: 'grab_melon',
  nose: 'grab_nose',
  tail: 'grab_tail',
};

export function restingGrab(): AirGrab {
  return { kind: null, button: null, seconds: 0, holding: false, blocked: false };
}

const anyHeld = (input: GrabInput) => input.jump || input.grab;

export function restingGrabInput(): GrabInput {
  return { jump: false, grab: false, up: false, down: false, side: null };
}

function kindFor(button: GrabButton, input: GrabInput, riding: Riding): GrabKind {
  if (input.up) return 'nose';
  if (input.down) return 'tail';
  return button === 'grab' && input.side === HEEL_SIDE[riding] ? 'melon' : 'indy';
}

function pressedButton(input: GrabInput): GrabButton | null {
  if (input.grab) return 'grab';
  return input.jump ? 'jump' : null;
}

export function takeOffGrab(input: GrabInput): AirGrab {
  return { ...restingGrab(), blocked: anyHeld(input) };
}

export function grabInAir(grab: AirGrab, input: GrabInput, dt: number, riding: Riding): AirGrab {
  if (grab.blocked) return { ...grab, blocked: anyHeld(input) };
  if (grab.kind === null) {
    const button = pressedButton(input);
    if (button === null) return grab;
    return { ...grab, kind: kindFor(button, input, riding), button, holding: true };
  }
  if (!grab.holding) return grab;
  return grab.button && input[grab.button]
    ? { ...grab, seconds: grab.seconds + dt }
    : { ...grab, holding: false };
}

export function grabPoints(grab: AirGrab): number {
  if (!grab.kind || grab.seconds < GRAB.minSeconds) return 0;
  const full = GRAB.points[grab.kind] + GRAB.perSecond * grab.seconds;
  return Math.round(grab.holding ? full * GRAB.heldAtTouchdownPay : full);
}

export function grabClip(grab: AirGrab): ClipName | null {
  return grab.kind && grab.holding ? CLIP[grab.kind] : null;
}

const PRESS_CLIPS: Record<PressEnd, ClipName> = { nose: 'press_nose', tail: 'press_tail' };

export function riderClip(
  run: Run,
  grab: AirGrab,
  press: PressEnd | null,
  skids: boolean,
): ClipName {
  if ((run.phase === 'riding' || run.phase === 'grind') && press) return PRESS_CLIPS[press];
  if (run.phase === 'riding' && skids) return 'brake';
  return (run.phase === 'air' && grabClip(grab)) || clipFor(run);
}

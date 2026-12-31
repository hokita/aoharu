import type { ClipName } from './clips.ts';
import type { PressEnd } from './press.ts';
import { clipFor, type Run } from './run.ts';

export type GrabKind = 'indy' | 'melon' | 'nose' | 'tail';

export type GrabInput = { request: GrabKind | null; jump: boolean; brake: boolean };

export type AirGrab = {
  kind: GrabKind | null;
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

const BUTTON: Record<GrabKind, 'jump' | 'brake'> = {
  indy: 'jump',
  melon: 'brake',
  nose: 'jump',
  tail: 'jump',
};

const CLIP: Record<GrabKind, ClipName> = {
  indy: 'grab_indy',
  melon: 'grab_melon',
  nose: 'grab_nose',
  tail: 'grab_tail',
};

export function restingGrab(): AirGrab {
  return { kind: null, seconds: 0, holding: false, blocked: false };
}

const anyHeld = (input: GrabInput) => input.jump || input.brake;

export function restingGrabInput(): GrabInput {
  return { request: null, jump: false, brake: false };
}

export function takeOffGrab(input: GrabInput): AirGrab {
  return { ...restingGrab(), blocked: anyHeld(input) };
}

export function grabInAir(grab: AirGrab, input: GrabInput, dt: number): AirGrab {
  if (grab.blocked) return { ...grab, blocked: anyHeld(input) };
  if (grab.kind === null) {
    return input.request ? { ...grab, kind: input.request, holding: true } : grab;
  }
  if (!grab.holding) return grab;
  return input[BUTTON[grab.kind]]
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

import type { ClipName } from './clips.ts';
import { clipFor, type Run } from './run.ts';

export type GrabKind = 'indy' | 'melon' | 'nose' | 'tail';

export type AirGrab = {
  kind: GrabKind | null;
  seconds: number;
  holding: boolean;
  blocked: boolean;
};

export const GRAB = {
  points: { indy: 150, melon: 150, nose: 200, tail: 200 } satisfies Record<GrabKind, number>,
  perSecond: 400,
  minSeconds: 0.25,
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

export function takeOffGrab(request: GrabKind | null): AirGrab {
  return { ...restingGrab(), blocked: request !== null };
}

export function grabInAir(grab: AirGrab, request: GrabKind | null, dt: number): AirGrab {
  if (grab.blocked) return { ...grab, blocked: request !== null };
  if (grab.kind === null) return request ? { ...grab, kind: request, holding: true } : grab;
  if (!grab.holding) return grab;
  const stillHeld = request !== null && BUTTON[request] === BUTTON[grab.kind];
  return stillHeld ? { ...grab, seconds: grab.seconds + dt } : { ...grab, holding: false };
}

export function grabPoints(grab: AirGrab): number {
  if (!grab.kind || grab.holding || grab.seconds < GRAB.minSeconds) return 0;
  return Math.round(GRAB.points[grab.kind] + GRAB.perSecond * grab.seconds);
}

export function grabClip(grab: AirGrab): ClipName | null {
  return grab.kind && grab.holding ? CLIP[grab.kind] : null;
}

export function riderClip(run: Run, grab: AirGrab): ClipName {
  return (run.phase === 'air' && grabClip(grab)) || clipFor(run);
}

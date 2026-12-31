import { SLOPE_GRAVITY } from './ride.ts';

export const CLIPS = [
  'stance',
  'carve_left',
  'carve_right',
  'jump',
  'landing',
  'fall',
  'ready',
  'grab_indy',
  'grab_melon',
  'grab_nose',
  'grab_tail',
  'grind',
  'press_nose',
  'press_tail',
  'brake',
  'wobble',
] as const;

export type ClipName = (typeof CLIPS)[number];

export type Playback = 'loop' | 'once' | 'once-hold';

export type ClipState = { clip: ClipName; switches: number };

export const CROSS_FADE_SECONDS = 0.2;
export const LANDING_FADE_SECONDS = 0.3;
export const READY_FADE_SECONDS = 0.5;
export const GRAB_FADE_SECONDS = 0.15;
export const LANDING_MIN_ABSORB = 0.55;
export const LANDING_FULL_SPEED = 8;
const LANDING_SOFT_SPEED = 2.2;
export const CARVE_EASE_SECONDS = 0.15;
export const JUMP_TUCK_SECONDS = 0.73;
const MAX_JUMP_TIME_SCALE = 3;

const RIDING = ['stance', 'carve_left', 'carve_right'] as const;

type RidingClip = (typeof RIDING)[number];

export type CarveWeights = Record<RidingClip, number>;

export type Transition = { fadeIn: ClipName[]; fadeOut: ClipName[] };

const PLAYBACK: Record<ClipName, Playback> = {
  stance: 'loop',
  carve_left: 'loop',
  carve_right: 'loop',
  jump: 'once-hold',
  landing: 'once',
  fall: 'once-hold',
  ready: 'loop',
  grab_indy: 'loop',
  grab_melon: 'loop',
  grab_nose: 'loop',
  grab_tail: 'loop',
  grind: 'loop',
  press_nose: 'loop',
  press_tail: 'loop',
  brake: 'loop',
  wobble: 'loop',
};

const NEXT: Partial<Record<ClipName, ClipName>> = { jump: 'landing', landing: 'stance' };

export function playback(clip: ClipName): Playback {
  return PLAYBACK[clip];
}

export function startClips(clip: ClipName = 'stance'): ClipState {
  return { clip, switches: 0 };
}

export function requestClip(state: ClipState, clip: ClipName): ClipState {
  if (clip === state.clip && playback(clip) === 'loop') return state;
  return { clip, switches: state.switches + 1 };
}

export function clipFinished(state: ClipState, clip: ClipName): ClipState {
  const next = NEXT[clip];
  if (clip !== state.clip || !next) return state;
  return requestClip(state, next);
}

export function carveWeights(edge: number): CarveWeights {
  const amount = Math.min(Math.abs(edge), 1);
  return {
    stance: 1 - amount,
    carve_left: edge < 0 ? amount : 0,
    carve_right: edge > 0 ? amount : 0,
  };
}

export const isGrabClip = (clip: ClipName | null) => clip?.startsWith('grab_') ?? false;

export function fadeSeconds(from: ClipName | null, to: ClipName): number {
  if (to === 'landing') return LANDING_FADE_SECONDS;
  if (isGrabClip(from) || isGrabClip(to)) return GRAB_FADE_SECONDS;
  return from === 'ready' ? READY_FADE_SECONDS : CROSS_FADE_SECONDS;
}

export function fadeLevel(elapsed: number, seconds: number): number {
  const t = Math.min(Math.max(elapsed / seconds, 0), 1);
  return t * t * (3 - 2 * t);
}

export function easeCarve(current: number, target: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-dt / CARVE_EASE_SECONDS));
}

export type Shares = Partial<Record<ClipName, number>>;

export function landingWeights(impact: number): { landing: number; stance: number } {
  const hardness = (impact - LANDING_SOFT_SPEED) / (LANDING_FULL_SPEED - LANDING_SOFT_SPEED);
  const landing =
    LANDING_MIN_ABSORB + (1 - LANDING_MIN_ABSORB) * Math.min(Math.max(hardness, 0), 1);
  return { landing, stance: 1 - landing };
}

export function liveShares(
  clip: ClipName,
  edge: number | null,
  impact: number | null,
): Shares | undefined {
  if (clip === 'stance' && edge !== null) return carveWeights(edge);
  if (clip === 'landing' && impact !== null) return landingWeights(impact);
  return undefined;
}

export function restingShares(clip: ClipName): Shares {
  if (clip === 'stance') return carveWeights(0);
  if (clip === 'landing') return { landing: 1, stance: 0 };
  if (isGrabClip(clip)) return { [clip]: 1, jump: 0 };
  return { [clip]: 1 };
}

function family(clip: ClipName): ClipName[] {
  if (clip === 'stance') return [...RIDING];
  if (clip === 'landing') return ['landing', 'stance'];
  if (isGrabClip(clip)) return [clip, 'jump'];
  return [clip];
}

export function carriedOver(from: ClipName, to: ClipName): ClipName[] {
  return family(to).filter((clip) => from !== to && family(from).includes(clip));
}

export function transition(from: ClipName, to: ClipName): Transition {
  const fadeIn = family(to);
  return { fadeIn, fadeOut: family(from).filter((clip) => !fadeIn.includes(clip)) };
}

export function jumpTimeScale(climbSpeed: number): number {
  const toTop = Math.max(climbSpeed, 0) / -SLOPE_GRAVITY.y;
  if (toTop <= 0) return MAX_JUMP_TIME_SCALE;
  return Math.min(Math.max(JUMP_TUCK_SECONDS / toTop, 1), MAX_JUMP_TIME_SCALE);
}

export const CLIPS = ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall'] as const;

export type ClipName = (typeof CLIPS)[number];

export type Playback = 'loop' | 'once' | 'once-hold';

export type ClipState = { clip: ClipName; switches: number };

export const CROSS_FADE_SECONDS = 0.2;
export const CARVE_EASE_SECONDS = 0.15;

const RIDING = ['stance', 'carve_left', 'carve_right'] as const;

type RidingClip = (typeof RIDING)[number];

export type CarveWeights = Record<RidingClip, number>;

export type Transition = { fadeIn: ClipName[]; fadeOut: ClipName[] };

const PLAYBACK: Record<ClipName, Playback> = {
  stance: 'loop',
  carve_left: 'loop',
  carve_right: 'loop',
  jump: 'once',
  landing: 'once',
  fall: 'once-hold',
};

const NEXT: Partial<Record<ClipName, ClipName>> = { jump: 'landing', landing: 'stance' };

export function playback(clip: ClipName): Playback {
  return PLAYBACK[clip];
}

export function startClips(): ClipState {
  return { clip: 'stance', switches: 0 };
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

export function easeCarve(current: number, target: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-dt / CARVE_EASE_SECONDS));
}

function family(clip: ClipName): ClipName[] {
  return clip === 'stance' ? [...RIDING] : [clip];
}

export function transition(from: ClipName, to: ClipName): Transition {
  const fadeIn = family(to);
  return { fadeIn, fadeOut: family(from).filter((clip) => !fadeIn.includes(clip)) };
}

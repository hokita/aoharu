export const CLIPS = ['stance', 'carve_left', 'carve_right', 'jump', 'landing', 'fall'] as const;

export type ClipName = (typeof CLIPS)[number];

export type Playback = 'loop' | 'once' | 'once-hold';

export type ClipState = { clip: ClipName; switches: number };

export const CROSS_FADE_SECONDS = 0.2;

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

import { type AnimationAction, LoopOnce, LoopRepeat } from 'three';

import {
  type CarveWeights,
  type ClipName,
  CROSS_FADE_SECONDS,
  carveWeights,
  playback,
  transition,
} from '../core/clips.ts';

export type Actions = Partial<Record<string, AnimationAction | null>>;

const FLAT: Partial<Record<ClipName, number>> = carveWeights(0);

function start(action: AnimationAction, clip: ClipName, weight: number): void {
  const mode = playback(clip);
  action.reset();
  action.setLoop(mode === 'loop' ? LoopRepeat : LoopOnce, Number.POSITIVE_INFINITY);
  action.clampWhenFinished = mode !== 'loop';
  action.weight = weight;
}

export function switchClip(actions: Actions, from: ClipName | null, to: ClipName): void {
  const action = actions[to];
  if (from === to && action && playback(to) !== 'loop') {
    start(action, to, 1);
    action.setEffectiveWeight(1).play();
    return;
  }
  if (from === to && action?.isRunning()) return;
  const { fadeIn, fadeOut } = from && from !== to ? transition(from, to) : transition(to, to);
  const single = fadeIn.length === 1;
  for (const clip of fadeIn) {
    const action = actions[clip];
    if (!action) continue;
    start(action, clip, single ? 1 : (FLAT[clip] ?? 1));
    action.fadeIn(CROSS_FADE_SECONDS).play();
  }
  if (!from || from === to) return;
  for (const clip of fadeOut) actions[clip]?.fadeOut(CROSS_FADE_SECONDS);
}

export function blendCarve(actions: Actions, weights: CarveWeights): void {
  for (const [clip, weight] of Object.entries(weights)) {
    const action = actions[clip];
    if (action) action.weight = weight;
  }
}

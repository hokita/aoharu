import { type AnimationAction, LoopOnce, LoopRepeat } from 'three';

import { type ClipName, CROSS_FADE_SECONDS, playback } from '../core/clips.ts';

export function switchClip(
  previous: AnimationAction | null,
  next: AnimationAction,
  clip: ClipName,
): void {
  const mode = playback(clip);
  next.reset();
  next.setLoop(mode === 'loop' ? LoopRepeat : LoopOnce, Number.POSITIVE_INFINITY);
  next.clampWhenFinished = mode !== 'loop';
  if (previous === next) {
    next.setEffectiveWeight(1).play();
    return;
  }
  next.fadeIn(CROSS_FADE_SECONDS).play();
  previous?.fadeOut(CROSS_FADE_SECONDS);
}

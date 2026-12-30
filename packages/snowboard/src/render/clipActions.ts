import { type AnimationAction, LoopOnce, LoopRepeat } from 'three';

import {
  type ClipName,
  carriedOver,
  fadeLevel,
  fadeSeconds,
  playback,
  restingShares,
  type Shares,
  transition,
} from '../core/clips.ts';

export type Actions = Partial<Record<string, AnimationAction | null>>;

type Fade = { from: number; out: boolean; elapsed: number; seconds: number };

function start(action: AnimationAction, clip: ClipName): void {
  const mode = playback(clip);
  action.reset();
  action.setLoop(mode === 'loop' ? LoopRepeat : LoopOnce, Number.POSITIVE_INFINITY);
  action.clampWhenFinished = mode !== 'loop';
}

function shown(action: AnimationAction | null | undefined): number {
  return action?.isScheduled() && action.enabled ? action.weight : 0;
}

export function clipBlender() {
  const fades = new Map<ClipName, Fade>();
  let shares: Shares = restingShares('stance');

  function fadeTo(actions: Actions, clip: ClipName, out: boolean, seconds: number): number {
    const from = shown(actions[clip]);
    fades.set(clip, { from, out, elapsed: 0, seconds });
    return from;
  }

  return {
    switchClip(actions: Actions, from: ClipName | null, to: ClipName): void {
      const action = actions[to];
      if (from === to && action && playback(to) !== 'loop') {
        start(action, to);
        fades.set(to, { from: 1, out: false, elapsed: 0, seconds: fadeSeconds(from, to) });
        action.play();
        return;
      }
      if (from === to && action?.isRunning()) return;
      const { fadeIn, fadeOut } = from && from !== to ? transition(from, to) : transition(to, to);
      shares = { ...shares, ...restingShares(to) };
      const seconds = fadeSeconds(from, to);
      const carried = from ? carriedOver(from, to) : [];
      for (const clip of fadeIn) {
        const incoming = actions[clip];
        if (!incoming) continue;
        const shownLevel = fadeTo(actions, clip, false, seconds);
        if (carried.includes(clip) && incoming.isScheduled()) continue;
        if (incoming.isRunning() && playback(clip) === 'loop') continue;
        start(incoming, clip);
        incoming.weight = shownLevel;
        incoming.play();
      }
      if (!from || from === to) return;
      for (const clip of fadeOut) fadeTo(actions, clip, true, seconds);
    },

    step(actions: Actions, seconds: number, live?: Shares): void {
      if (live) shares = { ...shares, ...live };
      for (const [clip, fade] of fades) {
        fade.elapsed += seconds;
        const action = actions[clip];
        if (!action) continue;
        const target = fade.out ? 0 : (shares[clip] ?? 1);
        const eased = fadeLevel(fade.elapsed, fade.seconds);
        action.weight = fade.from + (target - fade.from) * eased;
        if (fade.out && eased === 1) {
          action.enabled = false;
          fades.delete(clip);
        }
      }
    },
  };
}

import { AnimationClip, AnimationMixer, NumberKeyframeTrack, Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { CROSS_FADE_SECONDS } from '../../core/clips.ts';
import { switchClip } from '../clipActions.ts';

function rig() {
  const root = new Object3D();
  const mixer = new AnimationMixer(root);
  const clip = (name: string) =>
    new AnimationClip(name, 1, [new NumberKeyframeTrack('.position[x]', [0, 1], [0, 1])]);
  return {
    mixer,
    stance: mixer.clipAction(clip('stance')),
    jump: mixer.clipAction(clip('jump')),
  };
}

describe('switchClip', () => {
  it('cross-fades from the playing clip into a new one', () => {
    const { mixer, stance, jump } = rig();
    switchClip(null, stance, 'stance');
    mixer.update(1);
    switchClip(stance, jump, 'jump');
    mixer.update(CROSS_FADE_SECONDS / 2);
    expect(jump.getEffectiveWeight()).toBeGreaterThan(0);
    expect(jump.getEffectiveWeight()).toBeLessThan(1);
    expect(stance.getEffectiveWeight()).toBeGreaterThan(0);
  });

  it('restarts the playing one-shot at full weight instead of fading it in from nothing', () => {
    const { mixer, jump } = rig();
    switchClip(null, jump, 'jump');
    mixer.update(0.5);
    switchClip(jump, jump, 'jump');
    mixer.update(0.01);
    expect(jump.getEffectiveWeight()).toBe(1);
    expect(jump.time).toBeLessThan(0.05);
  });
});

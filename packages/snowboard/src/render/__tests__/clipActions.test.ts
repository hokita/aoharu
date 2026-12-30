import { AnimationClip, AnimationMixer, NumberKeyframeTrack, Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { CLIPS, CROSS_FADE_SECONDS, carveWeights } from '../../core/clips.ts';
import { blendCarve, switchClip } from '../clipActions.ts';

function rig() {
  const root = new Object3D();
  const mixer = new AnimationMixer(root);
  const clip = (name: string) =>
    new AnimationClip(name, 1, [new NumberKeyframeTrack('.position[x]', [0, 1], [0, 1])]);
  const actions = Object.fromEntries(CLIPS.map((name) => [name, mixer.clipAction(clip(name))]));
  return { mixer, actions };
}

const weight = (actions: ReturnType<typeof rig>['actions'], name: string) =>
  actions[name]?.getEffectiveWeight() ?? Number.NaN;

describe('switchClip', () => {
  it('cross-fades from the playing clip into a new one', () => {
    const { mixer, actions } = rig();
    switchClip(actions, null, 'stance');
    mixer.update(1);
    switchClip(actions, 'stance', 'jump');
    mixer.update(CROSS_FADE_SECONDS / 2);
    expect(weight(actions, 'jump')).toBeGreaterThan(0);
    expect(weight(actions, 'jump')).toBeLessThan(1);
    expect(weight(actions, 'stance')).toBeGreaterThan(0);
  });

  it('starts riding on stance alone, with the carves ready at zero', () => {
    const { mixer, actions } = rig();
    switchClip(actions, null, 'stance');
    mixer.update(1);
    expect(weight(actions, 'stance')).toBe(1);
    expect(weight(actions, 'carve_left')).toBe(0);
    expect(actions.carve_left?.isRunning()).toBe(true);
  });

  it('fades the whole riding family out on take-off', () => {
    const { mixer, actions } = rig();
    switchClip(actions, null, 'stance');
    mixer.update(1);
    blendCarve(actions, carveWeights(0.5));
    switchClip(actions, 'stance', 'jump');
    mixer.update(CROSS_FADE_SECONDS + 0.01);
    expect(weight(actions, 'stance')).toBe(0);
    expect(weight(actions, 'carve_right')).toBe(0);
    expect(weight(actions, 'jump')).toBe(1);
  });

  it('restarts the playing one-shot at full weight instead of fading it in from nothing', () => {
    const { mixer, actions } = rig();
    switchClip(actions, null, 'jump');
    mixer.update(0.5);
    switchClip(actions, 'jump', 'jump');
    mixer.update(0.01);
    expect(weight(actions, 'jump')).toBe(1);
    expect(actions.jump?.time).toBeLessThan(0.05);
  });

  it('restarts the riding family when every action was stopped under it', () => {
    const { mixer, actions } = rig();
    switchClip(actions, null, 'stance');
    mixer.update(1);
    mixer.stopAllAction();
    switchClip(actions, 'stance', 'stance');
    mixer.update(1);
    expect(actions.stance?.isRunning()).toBe(true);
    expect(weight(actions, 'stance')).toBe(1);
  });

  it('plays a picked carve clip at full weight', () => {
    const { mixer, actions } = rig();
    switchClip(actions, null, 'stance');
    mixer.update(1);
    switchClip(actions, 'stance', 'carve_left');
    mixer.update(CROSS_FADE_SECONDS + 0.01);
    expect(weight(actions, 'carve_left')).toBe(1);
    expect(weight(actions, 'stance')).toBe(0);
  });
});

describe('blendCarve', () => {
  it('shares the riding pose between stance and the carve by the given weights', () => {
    const { mixer, actions } = rig();
    switchClip(actions, null, 'stance');
    mixer.update(1);
    blendCarve(actions, carveWeights(-0.3));
    mixer.update(0.01);
    expect(weight(actions, 'stance')).toBeCloseTo(0.7, 5);
    expect(weight(actions, 'carve_left')).toBeCloseTo(0.3, 5);
    expect(weight(actions, 'carve_right')).toBe(0);
  });
});

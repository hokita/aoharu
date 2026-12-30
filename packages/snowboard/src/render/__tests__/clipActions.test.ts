import { AnimationClip, AnimationMixer, NumberKeyframeTrack, Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import {
  CLIPS,
  CROSS_FADE_SECONDS,
  carveWeights,
  GRAB_FADE_SECONDS,
  LANDING_FADE_SECONDS,
  landingWeights,
  READY_FADE_SECONDS,
} from '../../core/clips.ts';
import { clipBlender } from '../clipActions.ts';

function rig() {
  const root = new Object3D();
  const mixer = new AnimationMixer(root);
  const clip = (name: string) =>
    new AnimationClip(name, 1, [new NumberKeyframeTrack('.position[x]', [0, 1], [0, 1])]);
  const actions = Object.fromEntries(CLIPS.map((name) => [name, mixer.clipAction(clip(name))]));
  const blender = clipBlender();
  const advance = (seconds: number, carve?: number) => {
    blender.step(actions, seconds, carve === undefined ? undefined : carveWeights(carve));
    mixer.update(seconds);
  };
  const land = (seconds: number, impact: number) => {
    blender.step(actions, seconds, landingWeights(impact));
    mixer.update(seconds);
  };
  return { mixer, actions, blender, advance, land };
}

const weight = (actions: ReturnType<typeof rig>['actions'], name: string) =>
  actions[name]?.getEffectiveWeight() ?? Number.NaN;

describe('clipBlender.switchClip', () => {
  it('cross-fades from the playing clip into a new one', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    blender.switchClip(actions, 'stance', 'jump');
    advance(CROSS_FADE_SECONDS / 2);
    expect(weight(actions, 'jump')).toBeGreaterThan(0);
    expect(weight(actions, 'jump')).toBeLessThan(1);
    expect(weight(actions, 'stance')).toBeGreaterThan(0);
  });

  it('eases the cross-fade in and out instead of changing weight at a constant rate', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    blender.switchClip(actions, 'stance', 'jump');
    advance(CROSS_FADE_SECONDS / 4);
    const early = weight(actions, 'jump');
    advance(CROSS_FADE_SECONDS / 4);
    const middle = weight(actions, 'jump');
    expect(early).toBeLessThan(0.2);
    expect(middle).toBeCloseTo(0.5, 5);
    expect(middle - early).toBeGreaterThan(early);
  });

  it('turns her from the ready pose into the ride over the start fade', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'ready');
    advance(1);
    blender.switchClip(actions, 'ready', 'stance');
    advance(CROSS_FADE_SECONDS + 0.01);
    expect(weight(actions, 'ready')).toBeGreaterThan(0);
    advance(READY_FADE_SECONDS - CROSS_FADE_SECONDS);
    expect(weight(actions, 'ready')).toBe(0);
    expect(weight(actions, 'stance')).toBe(1);
  });

  it('absorbs a soft landing partly, keeping the stance under the landing clip', () => {
    const { actions, blender, advance, land } = rig();
    blender.switchClip(actions, null, 'jump');
    advance(0.5);
    blender.switchClip(actions, 'jump', 'landing');
    land(LANDING_FADE_SECONDS + 0.01, 2.2);
    const soft = landingWeights(2.2);
    expect(weight(actions, 'landing')).toBeCloseTo(soft.landing, 5);
    expect(weight(actions, 'stance')).toBeCloseTo(soft.stance, 5);
    expect(weight(actions, 'jump')).toBe(0);
  });

  it('lands on the landing clip alone when no impact is given', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'jump');
    advance(0.5);
    blender.switchClip(actions, 'jump', 'landing');
    advance(LANDING_FADE_SECONDS + 0.01);
    expect(weight(actions, 'landing')).toBe(1);
    expect(weight(actions, 'stance')).toBe(0);
  });

  it('rides on from the stance a soft landing left showing', () => {
    const { actions, blender, advance, land } = rig();
    blender.switchClip(actions, null, 'jump');
    advance(0.5);
    blender.switchClip(actions, 'jump', 'landing');
    land(0.4, 2.2);
    const stanceTime = actions.stance?.time ?? 0;
    blender.switchClip(actions, 'landing', 'stance');
    advance(0.01, 0);
    expect(weight(actions, 'stance')).toBeGreaterThanOrEqual(landingWeights(2.2).stance);
    expect(actions.stance?.time).toBeGreaterThan(stanceTime);
    advance(CROSS_FADE_SECONDS, 0);
    expect(weight(actions, 'stance')).toBe(1);
    expect(weight(actions, 'landing')).toBe(0);
  });

  it('settles the jump into the landing over the longer landing fade', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'jump');
    advance(0.5);
    blender.switchClip(actions, 'jump', 'landing');
    advance(CROSS_FADE_SECONDS + 0.01);
    expect(weight(actions, 'landing')).toBeLessThan(1);
    expect(weight(actions, 'jump')).toBeGreaterThan(0);
    advance(LANDING_FADE_SECONDS - CROSS_FADE_SECONDS);
    expect(weight(actions, 'landing')).toBe(1);
    expect(weight(actions, 'jump')).toBe(0);
  });

  it('starts riding on stance alone, with the carves ready at zero', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    expect(weight(actions, 'stance')).toBe(1);
    expect(weight(actions, 'carve_left')).toBe(0);
    expect(actions.carve_left?.isRunning()).toBe(true);
  });

  it('fades the whole riding family out on take-off', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1, 0.5);
    blender.switchClip(actions, 'stance', 'jump');
    advance(CROSS_FADE_SECONDS + 0.01);
    expect(weight(actions, 'stance')).toBe(0);
    expect(weight(actions, 'carve_right')).toBe(0);
    expect(weight(actions, 'jump')).toBe(1);
  });

  it('keeps the carve share while the riding family fades out', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1, 0.5);
    blender.switchClip(actions, 'stance', 'jump');
    advance(CROSS_FADE_SECONDS / 2);
    expect(weight(actions, 'carve_right')).toBeCloseTo(weight(actions, 'stance'), 5);
  });

  it('restarts the playing one-shot at full weight instead of fading it in from nothing', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'jump');
    advance(0.5);
    blender.switchClip(actions, 'jump', 'jump');
    advance(0.01);
    expect(weight(actions, 'jump')).toBe(1);
    expect(actions.jump?.time).toBeLessThan(0.05);
  });

  it('starts a new clip at no weight even when the mixer runs before the blender', () => {
    const { mixer, actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    blender.switchClip(actions, 'stance', 'jump');
    mixer.update(0.01);
    expect(weight(actions, 'jump')).toBe(0);
    expect(weight(actions, 'stance')).toBe(1);
  });

  it('fades out of a one-shot that finished and holds its last pose', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'jump');
    advance(1.5);
    blender.switchClip(actions, 'jump', 'landing');
    advance(0.01);
    expect(weight(actions, 'jump')).toBeGreaterThan(0.9);
  });

  it('restarts a one-shot picked again while it is still fading out', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'jump');
    advance(0.5);
    blender.switchClip(actions, 'jump', 'stance');
    advance(0.05);
    blender.switchClip(actions, 'stance', 'jump');
    advance(0.01);
    expect(actions.jump?.time).toBeLessThan(0.05);
  });

  it('restarts the riding family when every action was stopped under it', () => {
    const { mixer, actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    mixer.stopAllAction();
    blender.switchClip(actions, 'stance', 'stance');
    advance(1);
    expect(actions.stance?.isRunning()).toBe(true);
    expect(weight(actions, 'stance')).toBe(1);
  });

  it('plays a picked carve clip at full weight', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    blender.switchClip(actions, 'stance', 'carve_left');
    advance(CROSS_FADE_SECONDS + 0.01);
    expect(weight(actions, 'carve_left')).toBe(1);
    expect(weight(actions, 'stance')).toBe(0);
  });
});

describe('clipBlender with grabs', () => {
  it('fades a grab in over the held jump and back without replaying the jump', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'jump');
    advance(2);
    blender.switchClip(actions, 'jump', 'grab_indy');
    advance(GRAB_FADE_SECONDS);
    expect(weight(actions, 'grab_indy')).toBeCloseTo(1, 5);
    expect(weight(actions, 'jump')).toBeCloseTo(0, 5);
    blender.switchClip(actions, 'grab_indy', 'jump');
    advance(GRAB_FADE_SECONDS / 2);
    expect(actions.jump?.time).toBeCloseTo(1, 5);
    expect(weight(actions, 'jump')).toBeCloseTo(0.5, 5);
    advance(GRAB_FADE_SECONDS / 2);
    expect(weight(actions, 'jump')).toBeCloseTo(1, 5);
    expect(weight(actions, 'grab_indy')).toBe(0);
  });
});

describe('clipBlender in the clip viewer', () => {
  it('cross-fades from a picked carve back into stance without dropping to the bind pose', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    blender.switchClip(actions, 'stance', 'carve_left');
    advance(1);
    blender.switchClip(actions, 'carve_left', 'stance');
    advance(0.01);
    expect(weight(actions, 'carve_left')).toBeGreaterThan(0.9);
    expect(weight(actions, 'stance') + weight(actions, 'carve_left')).toBeCloseTo(1, 5);
  });

  it('returns to plain stance after a picked carve when no live carve is given', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    blender.switchClip(actions, 'stance', 'carve_left');
    advance(1);
    blender.switchClip(actions, 'carve_left', 'stance');
    advance(1);
    expect(weight(actions, 'stance')).toBe(1);
    expect(weight(actions, 'carve_left')).toBe(0);
  });
});

describe('clipBlender.step', () => {
  it('shares the riding pose between stance and the carve by the given weights', () => {
    const { actions, blender, advance } = rig();
    blender.switchClip(actions, null, 'stance');
    advance(1);
    advance(0.01, -0.3);
    expect(weight(actions, 'stance')).toBeCloseTo(0.7, 5);
    expect(weight(actions, 'carve_left')).toBeCloseTo(0.3, 5);
    expect(weight(actions, 'carve_right')).toBe(0);
  });
});

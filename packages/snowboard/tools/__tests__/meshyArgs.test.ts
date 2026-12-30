import { describe, expect, it } from 'vitest';

import { parseStep } from '../meshy/args.ts';

describe('parseStep', () => {
  it.each([
    ['character', { kind: 'character' }],
    ['board', { kind: 'board' }],
    ['rig-check', { kind: 'rig-check' }],
    ['rig', { kind: 'rig' }],
    ['head', { kind: 'head' }],
    ['head-2', { kind: 'head-2' }],
    ['motion:jump', { kind: 'motion', clip: 'jump' }],
    ['animate:carve_left', { kind: 'animate', clip: 'carve_left' }],
  ])('reads %s', (arg, step) => {
    expect(parseStep(arg)).toEqual(step);
  });

  it.each(['', 'texture', 'motion', 'motion:backflip', 'rig:jump'])('refuses %j', (arg) => {
    expect(() => parseStep(arg)).toThrow('step must be one of');
  });
});

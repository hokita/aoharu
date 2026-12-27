import { describe, expect, it } from 'vitest';
import { Ambience } from '../ui/life/ambience';
import { stageBlossom } from '../ui/lifeBackdrop';

function setup(reduced = false) {
  const calls: string[] = [];
  const emitter = {
    emitting: false,
    start() {
      this.emitting = true;
      calls.push('start');
    },
    stop() {
      this.emitting = false;
      calls.push('stop');
    },
    setParticleTint(tint: number) {
      calls.push(`tint ${tint.toString(16)}`);
    },
  };
  const preference = { reduced };
  const ambience = new Ambience(emitter, () => preference.reduced);
  return { emitter, calls, preference, ambience };
}

describe('Ambience', () => {
  it('drifts petals in the blossom colour of a stage that has one', () => {
    const { emitter, calls, ambience } = setup();
    ambience.show(0);
    expect(emitter.emitting).toBe(true);
    expect(calls).toEqual([`tint ${stageBlossom(0)?.toString(16)}`, 'start']);
  });

  it('stops when the board moves to a stage without blossom', () => {
    const { emitter, ambience } = setup();
    ambience.show(0);
    ambience.show(1);
    expect(emitter.emitting).toBe(false);
  });

  it('keeps drifting without restarting when the same stage is repainted', () => {
    const { calls, ambience } = setup();
    ambience.show(0);
    ambience.show(0);
    expect(calls.filter((call) => call === 'start')).toHaveLength(1);
  });

  it('stays still when reduced motion is preferred, and stops if it is turned on later', () => {
    const { emitter, preference, ambience } = setup(true);
    ambience.show(0);
    expect(emitter.emitting).toBe(false);

    preference.reduced = false;
    ambience.show(0);
    expect(emitter.emitting).toBe(true);
    preference.reduced = true;
    ambience.show(0);
    expect(emitter.emitting).toBe(false);
  });
});

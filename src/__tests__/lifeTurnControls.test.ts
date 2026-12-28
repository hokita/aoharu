import { describe, expect, it, vi } from 'vitest';
import { Tumble } from '../ui/life/controls/tumble';
import { SideButton, SpinButton } from '../ui/life/controls/turnControls';
import { TUMBLE_FLOOR_MS } from '../ui/lifeDice';
import { FakeSprite, fakeFxScene } from './support/fakeFxScene';
import { fakeButton, fakeRowText } from './support/lifeBuilders';

function spinRig() {
  const fx = fakeFxScene();
  const button = Object.assign(new FakeSprite(), fakeButton());
  const label = Object.assign(fakeRowText(), {
    scale: 1,
    setScale(scale: number) {
      this.scale = scale;
      return this;
    },
  });
  const spin = new SpinButton({ button, label }, fx.scene.tweens, (live) => ({
    texture: live ? 'texture-live' : 'texture-dead',
    ink: live ? 'ink-live' : 'ink-dead',
  }));
  return { fx, button, label, spin };
}

describe('SpinButton', () => {
  it('arms a roll with its label, texture and a pulse', () => {
    const { fx, button, label, spin } = spinRig();

    spin.setMode('roll');

    expect([button.interactive, button.cursor]).toEqual([true, true]);
    expect([button.texture, label.color]).toEqual(['texture-live', 'ink-live']);
    expect(label.text).toBe('サイコロを振る');
    expect(fx.liveTweens()).toBe(1);
  });

  it('disarms, stops the pulse and settles the scale when disabled', () => {
    const { fx, button, label, spin } = spinRig();
    spin.setMode('roll');
    button.setScale(1.04);

    spin.setMode('disabled');

    expect(button.interactive).toBe(false);
    expect(fx.liveTweens()).toBe(0);
    expect([button.scale, label.scale]).toEqual([1, 1]);
    expect([button.texture, label.color]).toEqual(['texture-dead', 'ink-dead']);
  });

  it('keeps a single pulse when re-armed', () => {
    const { fx, spin } = spinRig();

    spin.setMode('roll');
    spin.setMode('throw');

    expect(fx.liveTweens()).toBe(1);
  });
});

const sideLook = (live: boolean) => ({
  texture: live ? 'texture-live' : 'texture-dead',
  ink: live ? 'ink-live' : 'ink-dead',
});

function sideRig() {
  const button = Object.assign(new FakeSprite(), fakeButton());
  const label = Object.assign(new FakeSprite(), fakeRowText());
  return { button, label, side: new SideButton({ button, label }, sideLook) };
}

describe('SideButton', () => {
  it('shows a live button armed, in the live look, with its label', () => {
    const { button, label, side } = sideRig();

    side.show({ visible: true, live: true, label: 'カード 2まい' });

    expect([button.visible, label.visible]).toEqual([true, true]);
    expect([button.texture, label.color]).toEqual(['texture-live', 'ink-live']);
    expect(button.interactive).toBe(true);
    expect(label.text).toBe('カード 2まい');
  });

  it('disarms a dead button and draws it in the dead look', () => {
    const { button, label, side } = sideRig();
    side.show({ visible: true, live: true });

    side.show({ visible: true, live: false });

    expect([button.texture, label.color]).toEqual(['texture-dead', 'ink-dead']);
    expect(button.interactive).toBe(false);
  });

  it('hides every part and keeps its label when given none', () => {
    const { button, label, side } = sideRig();
    label.setText('やすむ');

    side.show({ visible: false, live: false });

    expect([button.visible, label.visible]).toEqual([false, false]);
    expect(label.text).toBe('やすむ');
  });

  it('disarms on demand and looks dead while it is', () => {
    const { button, label, side } = sideRig();
    side.show({ visible: true, live: true });

    side.disarm();

    expect(button.interactive).toBe(false);
    expect([button.texture, label.color]).toEqual(['texture-dead', 'ink-dead']);
  });
});

function tumbleRig() {
  const die = {
    show: vi.fn(),
    hide: vi.fn(),
    startTumble: vi.fn(),
    stopTumble: vi.fn(),
    throw: vi.fn(),
  };
  const clock = { now: 1000 };
  return { die, clock, tumble: new Tumble(die, clock) };
}

describe('Tumble', () => {
  it('puts a tumbling die in hand', () => {
    const { die, tumble } = tumbleRig();

    tumble.start();

    expect(tumble.active).toBe(true);
    expect(die.show).toHaveBeenCalled();
    expect(die.startTumble).toHaveBeenCalled();
  });

  it('lets the die go only after it has tumbled a moment', () => {
    const { clock, tumble } = tumbleRig();
    tumble.start();

    clock.now += TUMBLE_FLOOR_MS - 1;
    const early = tumble.ready();
    clock.now += 1;

    expect([early, tumble.ready()]).toEqual([false, true]);
  });

  it('takes down a die tumbling in hand, and leaves one that is not alone', () => {
    const { die, tumble } = tumbleRig();
    expect(tumble.cancel()).toBe(false);
    expect(die.hide).not.toHaveBeenCalled();
    tumble.start();

    expect(tumble.cancel()).toBe(true);

    expect(tumble.active).toBe(false);
    expect(die.stopTumble).toHaveBeenCalled();
    expect(die.hide).toHaveBeenCalled();
  });

  it('throws the roll, leaving nothing in hand', () => {
    const { die, tumble } = tumbleRig();
    const hooks = { landed: vi.fn(), done: vi.fn() };
    tumble.start();

    tumble.throw(4, hooks);

    expect(tumble.active).toBe(false);
    expect(die.throw).toHaveBeenCalledWith(4, hooks);
  });
});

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
  const spin = new SpinButton({ button, label }, fx.scene.tweens, (style) => `texture-${style}`);
  return { fx, button, label, spin };
}

describe('SpinButton', () => {
  it('arms a roll with its label, texture and a pulse', () => {
    const { fx, button, label, spin } = spinRig();

    spin.setMode('roll');

    expect([button.interactive, button.cursor]).toEqual([true, true]);
    expect(button.texture).toBe('texture-primary');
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
    expect(button.texture).toBe('texture-disabled');
  });

  it('keeps a single pulse when re-armed', () => {
    const { fx, spin } = spinRig();

    spin.setMode('roll');
    spin.setMode('throw');

    expect(fx.liveTweens()).toBe(1);
  });
});

function sideRig() {
  const piece = () => Object.assign(new FakeSprite(), fakeButton());
  const parts = { button: piece(), label: piece(), count: Object.assign(piece(), fakeRowText()) };
  return { ...parts, side: new SideButton(parts) };
}

describe('SideButton', () => {
  it('shows a live button at full strength, armed, with its count', () => {
    const { button, label, count, side } = sideRig();

    side.show({ visible: true, live: true, count: '2まい' });

    expect([button.visible, label.visible, count.visible]).toEqual([true, true, true]);
    expect([button.alpha, label.alpha, count.alpha]).toEqual([1, 1, 1]);
    expect(button.interactive).toBe(true);
    expect(count.text).toBe('2まい');
  });

  it('dims and disarms a dead button', () => {
    const { button, label, count, side } = sideRig();
    side.show({ visible: true, live: true, count: '' });

    side.show({ visible: true, live: false, count: '' });

    expect([button.alpha, label.alpha, count.alpha]).toEqual([0.4, 0.5, 0.5]);
    expect(button.interactive).toBe(false);
  });

  it('hides every part, and works without a count', () => {
    const button = Object.assign(new FakeSprite(), fakeButton());
    const label = Object.assign(new FakeSprite(), fakeButton());
    const side = new SideButton({ button, label });

    side.show({ visible: false, live: false });

    expect([button.visible, label.visible]).toEqual([false, false]);
  });

  it('disarms on demand and looks dead while it is', () => {
    const { button, label, count, side } = sideRig();
    side.show({ visible: true, live: true, count: '' });

    side.disarm();

    expect(button.interactive).toBe(false);
    expect([button.alpha, label.alpha, count.alpha]).toEqual([0.4, 0.5, 0.5]);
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

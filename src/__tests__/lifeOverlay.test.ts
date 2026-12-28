import { describe, expect, it } from 'vitest';

import { OverlayPanel } from '../ui/life/overlay';
import { FakeSprite, fakeFxScene } from './support/fakeFxScene';
import { fakeButton } from './support/lifeBuilders';

function setup(dimCatchesTaps = false, entrance: 'pop' | 'fade' = 'pop') {
  const fx = fakeFxScene();
  const ui = new FakeSprite().setVisible(false);
  const dim = Object.assign(new FakeSprite(), fakeButton());
  const inner = new FakeSprite();
  const buttons = [fakeButton(), fakeButton()];
  const panel = new OverlayPanel(fx.scene, { ui, dim, inner }, buttons, {
    dimCatchesTaps,
    entrance,
  });
  return { fx, ui, dim, inner, buttons, panel };
}

describe('OverlayPanel', () => {
  it('starts closed', () => {
    expect(setup().panel.visible).toBe(false);
  });

  it('pops in on open, showing the panel and arming every button', () => {
    const { fx, ui, inner, buttons, panel } = setup();

    panel.setActive(true);

    expect(ui.visible).toBe(true);
    expect(panel.visible).toBe(true);
    expect(inner).toMatchObject({ alpha: 0, scale: 0.92 });
    expect(buttons.map((button) => [button.interactive, button.cursor])).toEqual([
      [true, true],
      [true, true],
    ]);
    fx.finishTweens();
    expect(inner).toMatchObject({ alpha: 1, scale: 1 });
  });

  it('fades a full sheet in without scaling it, so the board never shows round its edges', () => {
    const { fx, inner, panel } = setup(false, 'fade');

    panel.setActive(true);

    expect(inner).toMatchObject({ alpha: 0, scale: 1 });
    fx.finishTweens();
    expect(inner).toMatchObject({ alpha: 1, scale: 1 });
  });

  it('does not pop in again while already open', () => {
    const { fx, panel } = setup();
    panel.setActive(true);
    fx.finishTweens();

    panel.setActive(true);

    expect(fx.liveTweens()).toBe(0);
  });

  it('closes at rest, hidden, with every button disarmed', () => {
    const { fx, ui, dim, inner, buttons, panel } = setup();
    panel.setActive(true);

    panel.setActive(false);

    expect(fx.liveTweens()).toBe(0);
    expect(ui.visible).toBe(false);
    expect(dim.alpha).toBe(1);
    expect(inner).toMatchObject({ alpha: 1, scale: 1 });
    expect(buttons.every((button) => !button.interactive)).toBe(true);
  });

  it('leaves the dim inert by default', () => {
    const { dim, panel } = setup();

    panel.setActive(true);

    expect(dim.interactive).toBe(false);
  });

  it('arms the dim with the panel when it catches taps, without a hand cursor', () => {
    const { dim, panel } = setup(true);

    panel.setActive(true);
    expect([dim.interactive, dim.cursor]).toEqual([true, false]);

    panel.setActive(false);
    expect(dim.interactive).toBe(false);
  });
});

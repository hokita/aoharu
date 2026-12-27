import { describe, expect, it, vi } from 'vitest';

import { OverlayPanel } from '../ui/life/overlay';
import { HandPanel } from '../ui/life/panels/hand';
import type { HandAction, HandMode, HandView } from '../ui/life/panels/handView';
import { TYPE } from '../ui/typeScale';
import { fakeFxScene } from './support/fakeFxScene';
import { fakeButton, fakeOverlayParts } from './support/lifeBuilders';

function fakePainter() {
  const painter = {
    views: [] as HandView[],
    buttons: [] as ReturnType<typeof fakeButton>[],
    press: (_action: HandAction) => {},
    paint(view: HandView, onPress: (action: HandAction) => void) {
      painter.views.push(view);
      painter.press = onPress;
      painter.buttons = view.items.flatMap((item) =>
        item.type === 'button' && item.live ? [fakeButton().setInteractive()] : [],
      );
      return painter.buttons;
    },
  };
  return painter;
}

function viewFor(mode: HandMode): HandView {
  return {
    title: mode,
    back: mode === 'hand' ? 'とじる' : 'もどる',
    items: [
      {
        type: 'button',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        text: 'x',
        fontSize: TYPE.label,
        live: true,
        action: { type: 'buy' },
      },
    ],
  };
}

function setup() {
  const overlay = fakeOverlayParts();
  const painter = fakePainter();
  const close = fakeButton();
  const actions = { play: vi.fn(), buy: vi.fn(), close: vi.fn() };
  const hand = new HandPanel(
    new OverlayPanel(fakeFxScene().scene, overlay, [close]),
    painter,
    viewFor,
    actions,
  );
  return { overlay, painter, close, actions, hand };
}

const titles = (painter: ReturnType<typeof fakePainter>) => painter.views.map((view) => view.title);

describe('HandPanel', () => {
  it('opens on the hand list with とじる armed', () => {
    const { overlay, painter, close, hand } = setup();

    hand.setActive(true);

    expect(overlay.ui.visible).toBe(true);
    expect(titles(painter)).toEqual(['hand']);
    expect(close.interactive).toBe(true);
  });

  it('plays a self card at once', () => {
    const { painter, actions, hand } = setup();
    hand.setActive(true);

    painter.press({ type: 'card', id: 'boots', kind: 'self' });

    expect(actions.play).toHaveBeenCalledWith({ card: 'boots' });
  });

  it('asks whom to hit before playing an attack card', () => {
    const { painter, actions, hand } = setup();
    hand.setActive(true);

    painter.press({ type: 'card', id: 'mischief', kind: 'attack' });
    expect(titles(painter)).toEqual(['hand', 'target']);
    expect(actions.play).not.toHaveBeenCalled();

    painter.press({ type: 'target', index: 2 });
    expect(actions.play).toHaveBeenCalledWith({ card: 'mischief', target: 2 });
  });

  it('asks which face before playing ねらいうち', () => {
    const { painter, actions, hand } = setup();
    hand.setActive(true);

    painter.press({ type: 'card', id: 'aim', kind: 'self' });
    expect(titles(painter)).toEqual(['hand', 'face']);

    painter.press({ type: 'face', face: 5 });
    expect(actions.play).toHaveBeenCalledWith({ card: 'aim', face: 5 });
  });

  it('buys through its action', () => {
    const { painter, actions, hand } = setup();
    hand.setActive(true);

    painter.press({ type: 'buy' });

    expect(actions.buy).toHaveBeenCalledTimes(1);
  });

  it('goes back from a picker to the hand list, forgetting the card', () => {
    const { painter, actions, hand } = setup();
    hand.setActive(true);
    painter.press({ type: 'card', id: 'mischief', kind: 'attack' });

    hand.back();
    painter.press({ type: 'target', index: 1 });

    expect(titles(painter)).toEqual(['hand', 'target', 'hand']);
    expect(actions.close).not.toHaveBeenCalled();
    expect(actions.play).not.toHaveBeenCalled();
  });

  it('closes through its action when back is pressed on the hand list', () => {
    const { actions, hand } = setup();
    hand.setActive(true);

    hand.back();

    expect(actions.close).toHaveBeenCalledTimes(1);
  });

  it('disarms every button and forgets the picker when it closes', () => {
    const { overlay, painter, close, hand } = setup();
    hand.setActive(true);
    painter.press({ type: 'card', id: 'mischief', kind: 'attack' });
    const picker = painter.buttons;

    hand.setActive(false);

    expect(overlay.ui.visible).toBe(false);
    expect(picker.some((button) => button.interactive)).toBe(false);
    expect(close.interactive).toBe(false);
    hand.setActive(true);
    expect(titles(painter).at(-1)).toBe('hand');
  });
});

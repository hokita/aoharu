import { describe, expect, it } from 'vitest';

import { buyPrice } from '../core/life/cards';
import { type HandItem, handView } from '../ui/life/panels/handView';
import { player, stateOf } from './support/lifeBuilders';

const seatOf = (index: number) => index + 10;

function holding(...cards: string[]) {
  return stateOf({ ...player('ひろ'), cards }, player('さくら'), player('ゆう'));
}

function buttons(items: HandItem[]) {
  return items.flatMap((item) => (item.type === 'button' ? [item] : []));
}

describe('handView, listing the hand', () => {
  it('titles the panel カード with a とじる button', () => {
    expect(handView('hand', holding(), seatOf)).toMatchObject({ title: 'カード', back: 'とじる' });
  });

  it('lists each card with a つかう button, faded when it cannot be played', () => {
    const view = handView('hand', holding('boots', 'mischief'), seatOf);

    expect(view.items.slice(0, 4)).toEqual([
      { type: 'text', x: -140, y: -100, text: 'スピードくつ', alpha: 1 },
      expect.objectContaining({
        type: 'button',
        x: 105,
        y: -100,
        text: 'つかう',
        live: true,
        action: { type: 'card', id: 'boots', kind: 'self' },
      }),
      { type: 'text', x: -140, y: -40, text: 'いじわる', alpha: 1 },
      expect.objectContaining({ y: -40, action: { type: 'card', id: 'mischief', kind: 'attack' } }),
    ]);
  });

  it('fades a card that cannot be played', () => {
    const shielded = stateOf(
      { ...player('ひろ'), cards: ['charm'], shield: true },
      player('さくら'),
    );

    const [label, use] = handView('hand', shielded, seatOf).items;

    expect(label).toMatchObject({ alpha: 0.5 });
    expect(use).toMatchObject({ live: false });
  });

  it('ends with the shop: a coin, the price and a かう button', () => {
    const items = handView('hand', holding(), seatOf).items;

    expect(items).toEqual([
      { type: 'coin', x: -140, y: 100 },
      { type: 'text', x: -114, y: 100, text: String(buyPrice(0)), alpha: 1 },
      expect.objectContaining({
        type: 'button',
        text: 'かう',
        live: true,
        action: { type: 'buy' },
      }),
    ]);
  });

  it('greys out かう when the player cannot afford a card', () => {
    const broke = stateOf({ ...player('ひろ'), stats: { ...player('ひろ').stats, money: 0 } });

    expect(buttons(handView('hand', broke, seatOf).items).at(-1)).toMatchObject({ live: false });
  });

  it('shows only the heading before the board has a state', () => {
    expect(handView('hand', null, seatOf)).toEqual({ title: 'カード', back: 'とじる', items: [] });
  });
});

describe('handView, picking a target', () => {
  it('offers every other player in their seat colour', () => {
    const view = handView('target', holding('mischief'), seatOf);

    expect(view).toMatchObject({ title: 'だれに？', back: 'もどる' });
    expect(buttons(view.items)).toEqual([
      expect.objectContaining({ x: 0, y: -100, width: 300, text: 'さくら', seat: 11, live: true }),
      expect.objectContaining({
        y: -40,
        text: 'ゆう',
        seat: 12,
        action: { type: 'target', index: 2 },
      }),
    ]);
  });
});

describe('handView, picking a face', () => {
  it('lays the six faces out three to a row', () => {
    const view = handView('face', holding('aim'), seatOf);

    expect(view).toMatchObject({ title: 'どの目？', back: 'もどる' });
    expect(buttons(view.items).map((item) => [item.text, item.x, item.y])).toEqual([
      ['1', -100, -80],
      ['2', 0, -80],
      ['3', 100, -80],
      ['4', -100, -4],
      ['5', 0, -4],
      ['6', 100, -4],
    ]);
  });
});

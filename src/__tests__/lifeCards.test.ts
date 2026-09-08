import { describe, expect, it } from 'vitest';

import {
  billAmount,
  buyPrice,
  CARDS,
  cardById,
  drawCard,
  forcedRollOf,
  HAND_CAP,
  handOf,
  rollDeltaOf,
  shieldOf,
  stressAmount,
} from '../core/life/cards';
import { createLife, type LifeState } from '../core/life/state';
import { handPanel, targetOptions } from '../ui/lifeCards';

describe('CARDS', () => {
  it('is the six cards of v1, self and attack', () => {
    expect(CARDS.map((card) => card.id)).toEqual([
      'boots',
      'charm',
      'aim',
      'mischief',
      'bill',
      'stressball',
    ]);
    expect(CARDS.filter((card) => card.kind === 'attack').map((card) => card.id)).toEqual([
      'mischief',
      'bill',
      'stressball',
    ]);
  });

  it('labels every card', () => {
    for (const card of CARDS) expect(card.label.length).toBeGreaterThan(0);
  });
});

describe('cardById', () => {
  it('finds a card by id and answers null over garbage', () => {
    expect(cardById('boots')?.label).toBe('スピードくつ');
    for (const garbage of ['ninja', null, undefined, 3, {}, []]) {
      expect(cardById(garbage)).toBeNull();
    }
  });
});

describe('drawCard', () => {
  it('reaches every card across the range', () => {
    const drawn = new Set(CARDS.map((_, i) => drawCard((i + 0.5) / CARDS.length)));
    expect(drawn.size).toBe(CARDS.length);
  });

  it('stays inside the deck for a draw of exactly 1', () => {
    expect(drawCard(1)).toBe(CARDS[CARDS.length - 1]);
    expect(drawCard(0)).toBe(CARDS[0]);
  });
});

describe('prices', () => {
  it('scale by stage', () => {
    expect(buyPrice(0)).toBe(100);
    expect(buyPrice(4)).toBe(500);
    expect(billAmount(2)).toBe(300);
    expect(stressAmount(0)).toBe(20);
    expect(stressAmount(4)).toBe(100);
  });

  it('caps the hand at three', () => {
    expect(HAND_CAP).toBe(3);
  });
});

// The readers are the `partnerOf` pattern: a legacy document has none of
// these keys, and garbage off the network must read as the empty value.
describe('total readers', () => {
  it('read an absent or malformed hand as empty', () => {
    expect(handOf({})).toEqual([]);
    expect(handOf({ cards: 'nope' })).toEqual([]);
    expect(handOf({ cards: ['boots', 3, 'charm', null] })).toEqual(['boots', 'charm']);
  });

  it('read modifiers with safe defaults', () => {
    expect(rollDeltaOf({})).toBe(0);
    expect(rollDeltaOf({ rollDelta: 3 })).toBe(3);
    expect(rollDeltaOf({ rollDelta: -2 })).toBe(-2);
    expect(rollDeltaOf({ rollDelta: Number.NaN })).toBe(0);
    // A fractional rollDelta must read as 0, exactly like forcedRoll's face
    // check below: it feeds straight into `Math.max(1, roll + rollDeltaOf)`,
    // and a fractional result there hands STAGES[stage].board an index that
    // is never one of its entries.
    expect(rollDeltaOf({ rollDelta: 0.5 })).toBe(0);
    expect(rollDeltaOf({ rollDelta: 2.5 })).toBe(0);
    expect(rollDeltaOf({ rollDelta: Number.POSITIVE_INFINITY })).toBe(0);
    expect(forcedRollOf({})).toBeNull();
    expect(forcedRollOf({ forcedRoll: 1 })).toBe(1);
    expect(forcedRollOf({ forcedRoll: 9 })).toBeNull();
    expect(forcedRollOf({ forcedRoll: 2.5 })).toBeNull();
    expect(shieldOf({})).toBe(false);
    expect(shieldOf({ shield: true })).toBe(true);
    expect(shieldOf({ shield: 'yes' })).toBe(false);
  });
});

describe('handPanel', () => {
  const withHand = (...hand: string[]): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand } : p)),
    };
  };

  it('lists the turn player’s hand with labels and kinds', () => {
    expect(handPanel(withHand('boots', 'bill')).rows).toEqual([
      { id: 'boots', label: 'スピードくつ', kind: 'self' },
      { id: 'bill', label: 'せいきゅう書', kind: 'attack' },
    ]);
  });

  it('prices the shop by stage and knows when buying is possible', () => {
    const panel = handPanel(withHand());
    expect(panel.price).toBe(100);
    expect(panel.canBuyNow).toBe(true);

    const broke = withHand();
    const poor: LifeState = {
      ...broke,
      players: broke.players.map((p) => ({ ...p, stats: { ...p.stats, money: 0 } })),
    };
    expect(handPanel(poor).canBuyNow).toBe(false);
  });

  it('skips junk hand entries rather than crashing', () => {
    const state = withHand('boots', 'ninja');
    expect(handPanel(state).rows.map((row) => row.id)).toEqual(['boots']);
  });
});

describe('targetOptions', () => {
  it('offers every player but the turn player', () => {
    const state = createLife(['あなた', 'あいて', 'だれか']);
    expect(targetOptions(state)).toEqual([
      { index: 1, name: 'あいて' },
      { index: 2, name: 'だれか' },
    ]);
  });
});

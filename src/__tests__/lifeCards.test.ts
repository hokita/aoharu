import { describe, expect, it } from 'vitest';

import {
  billAmount,
  buyPrice,
  CARDS,
  cardById,
  deckFor,
  drawCard,
  forcedRollOf,
  HAND_CAP,
  handOf,
  MAX_ROLL_DELTA,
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

describe('deckFor', () => {
  it('is the three self cards for a solo table', () => {
    expect(deckFor(1).map((card) => card.id)).toEqual(['boots', 'charm', 'aim']);
    for (const card of deckFor(1)) expect(card.kind).toBe('self');
  });

  it('is the full six-card deck for a 2+ table', () => {
    expect(deckFor(2)).toEqual(CARDS);
    expect(deckFor(4)).toEqual(CARDS);
  });

  it('is total over garbage — an absent or malformed count reads as solo', () => {
    for (const garbage of [undefined, Number.NaN, -1, 0, null, 'two'] as unknown[]) {
      expect(deckFor(garbage as number).map((card) => card.id)).toEqual(['boots', 'charm', 'aim']);
    }
  });
});

describe('drawCard', () => {
  it('reaches every card across the range for a 2+ table', () => {
    const drawn = new Set(CARDS.map((_, i) => drawCard((i + 0.5) / CARDS.length, 2)));
    expect(drawn.size).toBe(CARDS.length);
  });

  it('stays inside the deck for a draw of exactly 1', () => {
    expect(drawCard(1, 2)).toBe(CARDS[CARDS.length - 1]);
    expect(drawCard(0, 2)).toBe(CARDS[0]);
    expect(drawCard(1, 1)).toBe(deckFor(1)[deckFor(1).length - 1]);
    expect(drawCard(0, 1)).toBe(deckFor(1)[0]);
  });

  it('never draws an attack card for a solo table, across the whole range', () => {
    for (let i = 0; i <= 20; i++) {
      const draw = i / 20;
      expect(drawCard(draw, 1).kind).toBe('self');
    }
  });

  it('still reaches every card, including attacks, for a 2+ table', () => {
    const drawn = new Set<string>();
    for (let i = 0; i <= 60; i++) drawn.add(drawCard(i / 60, 2).id);
    expect(drawn).toEqual(new Set(CARDS.map((c) => c.id)));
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
    // A forged rollDelta outside the bound must read as 0, the same way a
    // non-integer does: playCard's boots branch mints `+ 3` off whatever
    // this returns, and a value already at the ceiling would mint one past
    // it — the same closure isRenderable's own bound depends on.
    expect(rollDeltaOf({ rollDelta: 1e9 })).toBe(0);
    expect(rollDeltaOf({ rollDelta: -1e9 })).toBe(0);
    expect(rollDeltaOf({ rollDelta: MAX_ROLL_DELTA })).toBe(MAX_ROLL_DELTA);
    expect(rollDeltaOf({ rollDelta: -MAX_ROLL_DELTA })).toBe(-MAX_ROLL_DELTA);
    expect(rollDeltaOf({ rollDelta: MAX_ROLL_DELTA + 1 })).toBe(0);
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
      { id: 'boots', label: 'スピードくつ', kind: 'self', live: true },
      { id: 'bill', label: 'せいきゅう書', kind: 'attack', live: true },
    ]);
  });

  // A row whose つかう would change nothing is drawn dead, the way a 就職 row
  // the player cannot afford is: the reducer refuses the play, so the panel
  // must not invite it. Without this the card looks spendable right up until
  // the tap does nothing.
  it('marks a row not live when playing it would change nothing', () => {
    const base = withHand('charm', 'boots');
    const shielded: LifeState = {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, shield: true } : p)),
    };

    expect(handPanel(shielded).rows.map((row) => ({ id: row.id, live: row.live }))).toEqual([
      { id: 'charm', live: false },
      { id: 'boots', live: true },
    ]);
  });

  // An attack card on a solo table is inert for the reason canPlay already
  // knows about — playCard's target check refuses it — so it greys too.
  it('marks an attack row not live on a solo table', () => {
    const base = createLife(['あなた']);
    const solo: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['mischief', 'boots'] })),
    };

    expect(handPanel(solo).rows.map((row) => ({ id: row.id, live: row.live }))).toEqual([
      { id: 'mischief', live: false },
      { id: 'boots', live: true },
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

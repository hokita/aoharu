import {
  buyPrice,
  CARDS,
  canBuy,
  createLife,
  drawCard,
  HAND_CAP,
  type LifeState,
  mustExam,
  type Player,
  reduce,
  STAGES,
  START_STATS,
  STRESS_LIMIT,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { spin } from './support/lifeStateFixtures';

describe('the buy action', () => {
  const buy = (state: LifeState, draw = 0): LifeState => reduce(state, { type: 'buy', draw });

  it('sells the drawn card, charges the stage price, and keeps the turn', () => {
    const state = buy(createLife(['あなた', 'あいて']), 0.99);

    expect(state.players[0].cards).toEqual([drawCard(0.99, 2).id]);
    expect(state.players[0].stats.money).toBe(START_STATS.money - buyPrice(0));
    expect(state.turn).toBe(0);
  });

  it('mints a closed log naming the card, moving nobody', () => {
    const state = buy(createLife(['あなた']), 0);

    expect(state.last).toEqual({
      player: 0,
      roll: 0,
      from: 0,
      to: 0,
      event: null,
      advancedFrom: null,
      step: 2,
      bought: drawCard(0, 1).id,
      seq: state.seq,
    });
  });

  it('refuses a buyer who cannot pay', () => {
    const base = createLife(['あなた']);
    const broke: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, stats: { ...p.stats, money: buyPrice(0) - 1 } })),
    };

    expect(buy(broke)).toBe(broke);
    expect(canBuy(broke)).toBe(false);
  });

  it('refuses a full hand', () => {
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'boots', 'boots'] })),
    };

    expect(full.players[0].cards).toHaveLength(HAND_CAP);
    expect(buy(full)).toBe(full);
  });

  it('refuses a bad draw and a finished match', () => {
    const fresh = createLife(['あなた']);
    for (const draw of [-0.1, 1.1, Number.NaN]) {
      expect(reduce(fresh, { type: 'buy', draw })).toBe(fresh);
    }
    const done: LifeState = { ...fresh, finished: true };
    expect(buy(done)).toBe(done);
  });

  it('waits its turn behind 入試 and 就職', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);

    expect(mustExam(state)).toBe(true);
    expect(buy(state)).toBe(state);
    expect(canBuy(state)).toBe(false);
  });

  it('a spin log carries no bought key at all', () => {
    const landed = spin(createLife(['あなた']), 3, 0);

    expect(landed.last !== null && 'bought' in landed.last).toBe(false);
  });
});

describe('spins consuming card effects', () => {
  const pending = (fields: Partial<Player>): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, ...fields } : p)),
    };
  };

  it('adds rollDelta to the throw and clears it', () => {
    const state = spin(pending({ rollDelta: 3 }), 2);

    expect(state.players[0].position).toBe(5);
    expect(state.players[0].rollDelta).toBe(0);
  });

  it('おまもり fires on a good square that stress has soured to bad', () => {
    const square = STAGES[0].board.findIndex((s, i) => i >= 1 && i <= 6 && s.tier === 'good');
    if (square === -1) throw new Error('no good square in reach');
    const state = spin(
      pending({ shield: true, stats: { ...START_STATS, stress: STRESS_LIMIT } }),
      square,
      0.5,
    );

    expect(state.last?.shielded).toBe(true);
    expect(state.last?.event).toBeNull();
    expect(state.last?.tier).toBeUndefined();
    expect(state.players[0].shield).toBe(false);
  });

  it('おまもり stays armed when stress only sours great to good', () => {
    const square = STAGES[0].board.findIndex((s, i) => i >= 1 && i <= 6 && s.tier === 'great');
    if (square === -1) throw new Error('no great square in reach');
    const state = spin(
      pending({ shield: true, stats: { ...START_STATS, stress: STRESS_LIMIT } }),
      square,
      0,
    );

    expect(state.last?.event).not.toBeNull();
    expect(state.players[0].shield).toBe(true);
    expect(state.last !== null && 'shielded' in state.last).toBe(false);
  });

  it('a fractional rollDelta off a malformed document reads as 0 and does not throw', () => {
    const state = pending({ rollDelta: 0.5 });

    expect(() => spin(state, 2)).not.toThrow();
    const after = spin(state, 2);
    expect(after.players[0].position).toBe(2);
    expect(after.players[0].rollDelta).toBe(0);
  });

  it('a forced roll wins over the thrown face, then clears', () => {
    const state = spin(pending({ forcedRoll: 1 }), 6);

    expect(state.players[0].position).toBe(1);
    expect(state.players[0].forcedRoll).toBeNull();
    expect(state.players[0].rollDelta).toBe(0);
  });

  it('records the effective roll in the log, so the die animates what happened', () => {
    const state = spin(pending({ forcedRoll: 1 }), 6);

    expect(state.last?.roll).toBe(1);
    expect(state.last?.to).toBe(1);
  });

  it('おまもり eats the event on a bad square and is consumed', () => {
    const square = STAGES[0].board.findIndex(
      (s, i) => i >= 1 && i <= 6 && (s.tier === 'bad' || s.tier === 'terrible'),
    );
    if (square === -1) throw new Error('no bad square in reach');

    const state = spin(pending({ shield: true }), square, 0.5);

    expect(state.players[0].shield).toBe(false);
    expect(state.players[0].stats).toEqual(START_STATS);
    expect(state.last?.event).toBeNull();
    expect(state.last?.shielded).toBe(true);
    expect(state.last?.step).toBe(2);
  });

  it('おまもり ignores good squares and stays armed', () => {
    const square = STAGES[0].board.findIndex(
      (s, i) => i >= 1 && i <= 6 && (s.tier === 'good' || s.tier === 'great'),
    );
    if (square === -1) throw new Error('no good square in reach');

    const state = spin(pending({ shield: true }), square, 0);

    expect(state.players[0].shield).toBe(true);
    expect(state.last?.event).not.toBeNull();
    expect(state.last !== null && 'shielded' in state.last).toBe(false);
  });
});

describe('solo tables never draw attack cards (P2 deadlock fix)', () => {
  const draws = Array.from({ length: 25 }, (_, i) => i / 25);
  const attackIds = new Set(CARDS.filter((c) => c.kind === 'attack').map((c) => c.id));
  const cardSquare = (stage = 0): number =>
    STAGES[stage].board.findIndex((square) => square.card === true);

  it('a solo buyer never receives an attack card, across the draw range', () => {
    for (const draw of draws) {
      const state = reduce(createLife(['あなた']), { type: 'buy', draw });
      const dealt = state.players[0].cards[0];
      expect(dealt).toBeDefined();
      expect(attackIds.has(dealt)).toBe(false);
    }
  });

  it('a solo player landing on カードマス never receives an attack card, across the draw range', () => {
    const square = cardSquare();
    for (const draw of draws) {
      const state = spin(createLife(['あなた']), square, draw);
      const dealt = state.players[0].cards[0];
      expect(dealt).toBeDefined();
      expect(attackIds.has(dealt)).toBe(false);
    }
  });

  it('a 2-player match can still receive attack cards, across the draw range', () => {
    const bought = draws.map(
      (draw) => reduce(createLife(['あなた', 'あいて']), { type: 'buy', draw }).players[0].cards[0],
    );
    const square = cardSquare();
    const dealt = draws.map(
      (draw) => spin(createLife(['あなた', 'あいて']), square, draw).players[0].cards[0],
    );
    expect([...bought, ...dealt].some((id) => attackIds.has(id))).toBe(true);
  });
});

describe('a forced face composes with a pending スピードくつ bonus', () => {
  const pending = (fields: Partial<Player>): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, ...fields } : p)),
    };
  };

  it('adds rollDelta on top of the forced face, and clears both', () => {
    const state = spin(pending({ forcedRoll: 1, rollDelta: 3 }), 6);

    expect(state.last?.roll).toBe(4);
    expect(state.players[0].position).toBe(4);
    expect(state.players[0].forcedRoll).toBeNull();
    expect(state.players[0].rollDelta).toBe(0);
  });

  it('lets スピードくつ answer an いじわる instead of being consumed for nothing', () => {
    const table = pending({ cards: ['boots'] });
    const hit = reduce(
      {
        ...table,
        turn: 1,
        players: table.players.map((p, i) => (i === 1 ? { ...p, cards: ['mischief'] } : p)),
      },
      { type: 'play', card: 'mischief', target: 0 },
    );
    expect(hit.players[0].forcedRoll).toBe(1);

    const boots = reduce({ ...hit, turn: 0 }, { type: 'play', card: 'boots' });
    const state = spin(boots, 4);

    expect(state.last?.roll).toBe(4);
    expect(state.players[0].position).toBe(4);
  });

  it('keeps the スピードくつ bonus when ねらいうち picks the face afterwards', () => {
    const boots = reduce(pending({ cards: ['boots', 'aim'] }), { type: 'play', card: 'boots' });
    const aim = reduce(boots, { type: 'play', card: 'aim', face: 6 });
    const state = spin(aim, 3);

    expect(state.last?.roll).toBe(9);
  });

  it('never composes a face below 1', () => {
    const state = spin(pending({ forcedRoll: 1, rollDelta: -5 }), 6);

    expect(state.last?.roll).toBe(1);
    expect(state.players[0].position).toBe(1);
  });
});

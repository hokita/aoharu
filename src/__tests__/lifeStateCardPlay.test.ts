import {
  billAmount,
  buyPrice,
  canBuy,
  canPlay,
  cardById,
  createLife,
  drawCard,
  type LifeState,
  MAX_ROLL_DELTA,
  type Player,
  reduce,
  START_STATS,
  stressAmount,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { advance, spin } from './support/lifeStateFixtures';

describe('playing self cards', () => {
  const holding = (...hand: string[]): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand } : p)),
    };
  };
  const play = (state: LifeState, card: string, extra?: { target?: number; face?: number }) =>
    reduce(state, { type: 'play', card, ...extra });

  it('スピードくつ banks +3 for the next spin and stacks', () => {
    const once = play(holding('boots', 'boots'), 'boots');
    expect(once.players[0].rollDelta).toBe(3);
    expect(once.players[0].cards).toEqual(['boots']);
    expect(once.turn).toBe(0);

    const twice = play(once, 'boots');
    expect(twice.players[0].rollDelta).toBe(6);
    expect(twice.players[0].cards).toEqual([]);
  });

  it('スピードくつ clamps rather than overflow the rollDelta bound', () => {
    const state = holding('boots');
    const forged = {
      ...state,
      players: state.players.map((p, i) => (i === 0 ? { ...p, rollDelta: MAX_ROLL_DELTA } : p)),
    };

    const after = play(forged, 'boots');

    expect(after.players[0].rollDelta).toBe(MAX_ROLL_DELTA);
    expect(Math.abs(after.players[0].rollDelta)).toBeLessThanOrEqual(MAX_ROLL_DELTA);
  });

  it('おまもり arms the shield', () => {
    const state = play(holding('charm'), 'charm');
    expect(state.players[0].shield).toBe(true);
    expect(state.players[0].cards).toEqual([]);
  });

  it('ねらいうち forces the chosen face', () => {
    const state = play(holding('aim'), 'aim', { face: 5 });
    expect(state.players[0].forcedRoll).toBe(5);
  });

  it('refuses ねらいうち without a real face', () => {
    for (const face of [undefined, 0, 7, 2.5, Number.NaN] as const) {
      const state = holding('aim');
      expect(play(state, 'aim', { face })).toBe(state);
    }
  });

  it('mints a closed log naming the card and what is left', () => {
    const state = play(holding('charm', 'boots'), 'charm');

    expect(state.last).toEqual({
      player: 0,
      roll: 0,
      from: 0,
      to: 0,
      event: null,
      advancedFrom: null,
      step: 2,
      card: { id: 'charm', left: 1 },
      seq: state.seq,
    });
  });

  it('refuses a card not in hand, and an unknown card', () => {
    const empty = holding();
    expect(play(empty, 'boots')).toBe(empty);
    const state = holding('boots');
    expect(play(state, 'ninja')).toBe(state);
  });

  it('removes one copy, not every copy', () => {
    const state = play(holding('boots', 'boots'), 'boots');
    expect(state.players[0].cards).toEqual(['boots']);
  });

  it('waits its turn behind 入試, and canPlay agrees', () => {
    let state = createLife(['あなた']);
    while (state.stage < UNIVERSITY_STAGE) state = spin(state, 6);
    const armed: LifeState = {
      ...state,
      players: state.players.map((p) => ({ ...p, cards: ['boots'] })),
    };

    expect(play(armed, 'boots')).toBe(armed);
    expect(canPlay(armed)).toBe(false);
    expect(canPlay(holding('boots'))).toBe(true);
    expect(canPlay(holding())).toBe(false);
  });
});

describe('playing attack cards', () => {
  const armed = (card: string): LifeState => {
    const base = createLife(['あなた', 'あいて', 'だれか']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: [card] } : p)),
    };
  };
  const play = (state: LifeState, card: string, target?: number) =>
    reduce(state, { type: 'play', card, target });

  it('いじわる forces the target to a 1', () => {
    const state = play(armed('mischief'), 'mischief', 1);

    expect(state.players[1].forcedRoll).toBe(1);
    expect(state.players[0].forcedRoll).toBeNull();
    expect(state.players[0].cards).toEqual([]);
    expect(state.turn).toBe(0);
  });

  it('せいきゅう書 moves the stage price from target to player', () => {
    const state = play(armed('bill'), 'bill', 2);

    expect(state.players[0].stats.money).toBe(START_STATS.money + billAmount(0));
    expect(state.players[2].stats.money).toBe(START_STATS.money - billAmount(0));
    expect(state.players[1].stats.money).toBe(START_STATS.money);
  });

  it('ストレスだま lands stage-scaled stress on the target alone', () => {
    const state = play(armed('stressball'), 'stressball', 1);

    expect(state.players[1].stats.stress).toBe(stressAmount(0));
    expect(state.players[0].stats.stress).toBe(0);
  });

  it('names the victim in the log', () => {
    const state = play(armed('mischief'), 'mischief', 1);

    expect(state.last?.card).toEqual({ id: 'mischief', target: 1, left: 0 });
  });

  it('refuses a missing, self, or out-of-range target', () => {
    for (const target of [undefined, 0, 3, -1, 1.5] as const) {
      const state = armed('bill');
      expect(play(state, 'bill', target)).toBe(state);
    }
  });
});

describe('card actions wait for an open event reveal', () => {
  const withMeans = (state: LifeState): LifeState => ({
    ...state,
    players: state.players.map((p, i) =>
      i === state.turn
        ? { ...p, stats: { ...p.stats, money: buyPrice(state.stage) + 50 }, cards: ['boots'] }
        : p,
    ),
  });

  const openAt = (step: 0 | 1 | 2): LifeState => {
    let state = withMeans(spin(createLife(['あなた', 'あいて']), 2, 0.1));
    if (state.last === null || state.last.event === null) {
      throw new Error('square 2 is expected to have an event');
    }
    for (let i = 0; i < step; i++) state = advance(state);
    return state;
  };

  it('refuses a buy while the reveal is open (step 0 or 1)', () => {
    for (const step of [0, 1] as const) {
      const state = openAt(step);
      expect(canBuy(state)).toBe(false);
      expect(reduce(state, { type: 'buy', draw: 0 })).toBe(state);
    }
  });

  it('refuses a play while the reveal is open (step 0 or 1)', () => {
    for (const step of [0, 1] as const) {
      const state = openAt(step);
      expect(canPlay(state)).toBe(false);
      expect(reduce(state, { type: 'play', card: 'boots' })).toBe(state);
    }
  });

  it('allows both once the reveal is closed (step 2), and canBuy/canPlay agree', () => {
    const state = openAt(2);
    expect(canBuy(state)).toBe(true);
    expect(canPlay(state)).toBe(true);

    const turn = state.turn;
    const bought = reduce(state, { type: 'buy', draw: 0 });
    expect(bought).not.toBe(state);
    expect(bought.players[turn].cards.length).toBe(state.players[turn].cards.length + 1);

    const played = reduce(state, { type: 'play', card: 'boots' });
    expect(played).not.toBe(state);
    expect(played.players[turn].rollDelta).toBe(3);
  });
});

describe('canPlay requires an actually-playable card (P2 deadlock fix)', () => {
  const withCards = (names: string[], hand: string[]): LifeState => {
    const base = createLife(names);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand } : p)),
    };
  };

  it('is false for a solo player holding only attack cards', () => {
    expect(canPlay(withCards(['あなた'], ['mischief']))).toBe(false);
    expect(canPlay(withCards(['あなた'], ['bill', 'stressball']))).toBe(false);
  });

  it('is true for a solo player once a self card joins the hand', () => {
    expect(canPlay(withCards(['あなた'], ['mischief', 'boots']))).toBe(true);
  });

  it('is still true for a 2-player holder of an attack card', () => {
    expect(canPlay(withCards(['あなた', 'あいて'], ['mischief']))).toBe(true);
  });

  it('skips unknown hand entries rather than counting them as playable', () => {
    expect(canPlay(withCards(['あなた'], ['ninja', 'mischief']))).toBe(false);
  });

  it('closes the deadlock: a legacy all-attack solo hand cannot be played', () => {
    const state = withCards(['あなた'], ['mischief', 'bill', 'stressball']);
    expect(canPlay(state)).toBe(false);
  });

  it('and per Part 1, a solo player cannot reach that hand by drawing', () => {
    for (let i = 0; i < 20; i++) {
      const draw = i / 20;
      expect(cardById(drawCard(draw, 1).id)?.kind).toBe('self');
    }
  });
});

describe('refusing a card play that would change nothing', () => {
  const armed = (hand: string[], fields: Partial<Player> = {}): LifeState => {
    const base = createLife(['あなた', 'あいて']);
    return {
      ...base,
      players: base.players.map((p, i) => (i === 0 ? { ...p, cards: hand, ...fields } : p)),
    };
  };
  const play = (state: LifeState, card: string, extra?: { face?: number }) =>
    reduce(state, { type: 'play', card, ...extra });

  it('refuses a second おまもり and leaves the card in hand', () => {
    const state = armed(['charm', 'charm'], { shield: true });

    expect(play(state, 'charm')).toBe(state);
    expect(state.players[0].cards).toEqual(['charm', 'charm']);
  });

  it('accepts おまもり while no shield is armed', () => {
    const state = play(armed(['charm']), 'charm');

    expect(state.players[0].shield).toBe(true);
    expect(state.players[0].cards).toEqual([]);
  });

  it('refuses ねらいうち at the face already forced', () => {
    const state = armed(['aim'], { forcedRoll: 1 });

    expect(play(state, 'aim', { face: 1 })).toBe(state);
  });

  it('accepts ねらいうち at a different face than the one forced', () => {
    const state = play(armed(['aim'], { forcedRoll: 1 }), 'aim', { face: 6 });

    expect(state.players[0].forcedRoll).toBe(6);
    expect(state.players[0].cards).toEqual([]);
  });

  it('still accepts スピードくつ under a pending forced roll', () => {
    const state = play(armed(['boots'], { forcedRoll: 1 }), 'boots');

    expect(state.players[0].rollDelta).toBe(3);
    expect(state.players[0].cards).toEqual([]);
  });

  it('canPlay is false when the only card in hand is an inert one', () => {
    expect(canPlay(armed(['charm'], { shield: true }))).toBe(false);
  });

  it('canPlay is still true when a live card sits beside the inert one', () => {
    expect(canPlay(armed(['charm', 'boots'], { shield: true }))).toBe(true);
  });
});

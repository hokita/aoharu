import {
  applyEffects,
  createLife,
  drawEvent,
  GOAL_INDEX,
  JOB_STAGE,
  type LifeState,
  MAX_STAT_MAGNITUDE,
  ROULETTE_MAX,
  reduce,
  rollRoulette,
  romancePool,
  STAGES,
  START_STATS,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { SPINS_PER_STAGE, spin, spinTimes, throughStages } from './support/lifeStateFixtures';

describe('createLife', () => {
  it('starts everyone on the first square with the starting stats', () => {
    const state = createLife(['あなた']);

    expect(state.players).toEqual([
      {
        id: 'p0',
        name: 'あなた',
        position: 0,
        stats: START_STATS,
        goal: false,
        job: null,
        graduated: null,
        partner: 'none',
        partnerName: null,
        children: 0,
        cards: [],
        rollDelta: 0,
        forcedRoll: null,
        shield: false,
      },
    ]);
    expect(state.turn).toBe(0);
    expect(state.stage).toBe(0);
    expect(state.last).toBeNull();
    expect(state.finished).toBe(false);
    expect(state.seq).toBe(0);
  });

  it('takes as many players as it is given names', () => {
    expect(createLife(['a', 'b', 'c']).players).toHaveLength(3);
  });
});

describe('reduce', () => {
  it('moves the acting player by the roll and applies the drawn event', () => {
    const state = spin(createLife(['あなた']), 3, 0.5);
    const tier = STAGES[0].board[3].tier;
    if (!tier) throw new Error('square 3 is expected to have a tier');

    expect(state.players[0].position).toBe(3);
    expect(state.players[0].stats).toEqual(
      applyEffects(START_STATS, drawEvent(0, tier, 0.5).effects),
    );
  });

  it('draws from the tier of the square landed on, not the square left', () => {
    const tier = STAGES[0].board[2].tier;
    if (!tier) throw new Error('square 2 is expected to have a tier');

    expect(spin(createLife(['あなた']), 2, 0).last?.event).toBe(drawEvent(0, tier, 0));
  });

  it('is deterministic: the same action folds to the same state', () => {
    const start = createLife(['あなた']);

    expect(spin(start, 4, 0.37)).toEqual(spin(start, 4, 0.37));
  });

  it('a different draw on the same square can land a different event', () => {
    const start = createLife(['あなた']);
    const events = [0, 0.25, 0.5, 0.75, 0.99].map((draw) => spin(start, 1, draw).last?.event);

    expect(new Set(events).size).toBeGreaterThan(1);
  });

  it('records what happened, for the scene to animate', () => {
    const state = spin(createLife(['あなた']), 2, 0.1);
    const tier = STAGES[0].board[2].tier;
    if (!tier) throw new Error('square 2 is expected to have a tier');

    expect(state.last).toEqual({
      player: 0,
      roll: 2,
      from: 0,
      to: 2,
      event: drawEvent(0, tier, 0.1),
      tier,
      advancedFrom: null,
      step: 0,
      seq: state.seq,
    });
  });

  it('logs no event for a square without a tier', () => {
    const state = spin(createLife(['あなた']), GOAL_INDEX);

    expect(state.last?.event).toBeNull();
    expect(state.last?.advancedFrom).toBe(0);
  });

  it('leaves the state it was given untouched', () => {
    const before = createLife(['あなた']);

    spin(before, 3);

    expect(before.players[0].position).toBe(0);
    expect(before.players[0].stats).toEqual(START_STATS);
    expect(before.last).toBeNull();
  });

  it('moves only the player whose turn it is', () => {
    const state = spin(createLife(['a', 'b']), 3);

    expect(state.players[0].position).toBe(3);
    expect(state.players[1].position).toBe(0);
    expect(state.players[1].stats).toEqual(START_STATS);
  });

  it('alternates turns between two players', () => {
    let state = createLife(['a', 'b']);
    expect(state.turn).toBe(0);

    state = spin(state, 1);
    expect(state.turn).toBe(1);

    state = spin(state, 1);
    expect(state.turn).toBe(0);
    expect(state.players[1].position).toBe(1);
  });

  it('skips a player who has already reached the goal', () => {
    let state = createLife(['a', 'b']);
    for (let i = 0; i < SPINS_PER_STAGE; i++) {
      state = spin(state, 6);
      if (!state.finished) state = spin(state, 1);
    }

    expect(state.players[0].goal).toBe(true);
    expect(state.finished).toBe(false);
    expect(state.turn).toBe(1);

    state = spin(state, 1);
    expect(state.turn).toBe(1);
    expect(state.players[0].position).toBe(GOAL_INDEX);
  });
});

describe('stages', () => {
  it('clamps at the goal rather than running off the board', () => {
    const atGoalSpin = spinTimes(createLife(['あなた']), 6, SPINS_PER_STAGE);

    expect(atGoalSpin.last?.to).toBe(GOAL_INDEX);
  });

  it('advances a full room to the next stage with everything reset but the stats', () => {
    const advanced = throughStages(1);

    expect(advanced.stage).toBe(1);
    expect(advanced.finished).toBe(false);
    expect(advanced.turn).toBe(0);
    expect(advanced.players[0].position).toBe(0);
    expect(advanced.players[0].goal).toBe(false);
    expect(advanced.last?.advancedFrom).toBe(0);
    expect(advanced.players[0].stats).not.toEqual(START_STATS);
  });

  it('opens the next stage on the first seat, even when the first seat arrived last', () => {
    let state = createLife(['a', 'b']);
    while (state.stage === 0) state = spin(state, state.turn === 0 ? 1 : 6);

    expect(state.last?.player).toBe(0);
    expect(state.turn).toBe(0);
  });

  it('waits at the goal until every player arrives', () => {
    let state = createLife(['a', 'b']);
    for (let i = 0; i < SPINS_PER_STAGE; i++) {
      state = spin(state, 6);
      if (!state.finished && state.turn === 1) state = spin(state, 1);
    }

    expect(state.players[0].goal).toBe(true);
    expect(state.stage).toBe(0);
    expect(state.last?.advancedFrom).toBeNull();
    expect(state.turn).toBe(1);
  });

  it("draws events from the current stage's pools", () => {
    const inStageTwo = spin(throughStages(1), 2, 0.1);
    const tier = STAGES[1].board[2].tier;
    if (!tier) throw new Error('stage 1 square 2 is expected to have a tier');

    expect(inStageTwo.last?.event).toBe(drawEvent(1, tier, 0.1));
  });

  it('finishes only after 社会人, not before', () => {
    expect(throughStages(JOB_STAGE).finished).toBe(false);
    expect(throughStages(JOB_STAGE).stage).toBe(JOB_STAGE);

    const done = throughStages(STAGES.length);
    expect(done.finished).toBe(true);
    expect(done.stage).toBe(STAGES.length - 1);
    expect(done.players[0].goal).toBe(true);
  });
});

describe('state transitions', () => {
  it('ignores a spin once everyone has finished', () => {
    const finished = throughStages(STAGES.length);

    expect(spin(finished, 6)).toBe(finished);
  });
});

describe('rollRoulette', () => {
  it('is 1 at the bottom of the range', () => {
    expect(rollRoulette(() => 0)).toBe(1);
  });

  it('is the maximum at the top of the range', () => {
    expect(rollRoulette(() => 0.999999)).toBe(ROULETTE_MAX);
  });

  it('never leaves the range, even for a random that returns exactly 1', () => {
    expect(rollRoulette(() => 1)).toBe(ROULETTE_MAX);
  });

  it('spreads across the whole range', () => {
    const seen = new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map((v) => rollRoulette(() => v)));

    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('stat mutations stay within MAX_STAT_MAGNITUDE', () => {
  const armed = (card: string, victimStats: Record<string, number>): LifeState => {
    const base = createLife(['あなた', 'あいて', 'だれか']);
    return {
      ...base,
      players: base.players.map((p, i) => {
        if (i === 0) return { ...p, cards: [card] };
        if (i === 1) return { ...p, stats: { ...p.stats, ...victimStats } };
        return p;
      }),
    };
  };

  it('せいきゅう書 on a forged victim at the money bound stays within it', () => {
    const state = armed('bill', { money: MAX_STAT_MAGNITUDE });

    const after = reduce(state, { type: 'play', card: 'bill', target: 1 });

    expect(Math.abs(after.players[1].stats.money)).toBeLessThanOrEqual(MAX_STAT_MAGNITUDE);
  });

  it('せいきゅう書 on a forged player at the money bound stays within it too', () => {
    const base = createLife(['あなた', 'あいて']);
    const forged: LifeState = {
      ...base,
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, cards: ['bill'], stats: { ...p.stats, money: MAX_STAT_MAGNITUDE } } : p,
      ),
    };

    const after = reduce(forged, { type: 'play', card: 'bill', target: 1 });

    expect(Math.abs(after.players[0].stats.money)).toBeLessThanOrEqual(MAX_STAT_MAGNITUDE);
  });

  it('ストレスだま on a forged victim at the stress bound stays within it', () => {
    const state = armed('stressball', { stress: MAX_STAT_MAGNITUDE });

    const after = reduce(state, { type: 'play', card: 'stressball', target: 1 });

    expect(Math.abs(after.players[1].stats.stress)).toBeLessThanOrEqual(MAX_STAT_MAGNITUDE);
  });

  const moneyGain = (() => {
    for (let square = 1; square <= ROULETTE_MAX; square++) {
      const tier = STAGES[0].board[square].tier;
      if (!tier) continue;
      const pool = STAGES[0].events[tier];
      const index = pool.findIndex((event) => (event.effects.money ?? 0) > 0);
      if (index !== -1) return { square, index, tier, pool };
    }
    return null;
  })();
  const moneyGainPoolLength = moneyGain
    ? moneyGain.pool.length + romancePool(0, moneyGain.tier, 'none').length
    : 1;
  const moneyGainDraw = moneyGain ? (moneyGain.index + 0.5) / moneyGainPoolLength : 0;

  it('ships a money-gain event within a spin of スタート, so the fixture exists', () => {
    expect(moneyGain).not.toBeNull();
  });

  it('a forged player at the money bound stays within it after landing a money event', () => {
    if (!moneyGain) throw new Error('no money-gain event in reach');
    const base = createLife(['あなた']);
    const atBound: LifeState = {
      ...base,
      players: base.players.map((p) => ({
        ...p,
        stats: { ...p.stats, money: MAX_STAT_MAGNITUDE },
      })),
    };

    const state = spin(atBound, moneyGain.square, moneyGainDraw);

    expect(Math.abs(state.players[0].stats.money)).toBeLessThanOrEqual(MAX_STAT_MAGNITUDE);
  });
});

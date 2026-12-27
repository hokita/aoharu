import {
  applyEffects,
  createLife,
  downgradeTier,
  drawCard,
  drawEvent,
  drawJobEvent,
  GOAL_INDEX,
  JOB_STAGE,
  jobById,
  type LifeState,
  MAX_ROLL_DELTA,
  ROULETTE_MAX,
  romancePool,
  STAGES,
  START_STATS,
  STRESS_LIMIT,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { calm, choose, spin, throughStages } from './support/lifeStateFixtures';

describe('interaction events', () => {
  const found = (() => {
    for (let square = 1; square <= ROULETTE_MAX; square++) {
      const tier = STAGES[0].board[square].tier;
      if (!tier) continue;
      const pool = STAGES[0].events[tier];
      const index = pool.findIndex((event) => event.others !== undefined);
      if (index !== -1) return { square, index, tier, pool, event: pool[index] };
    }
    return null;
  })();
  const poolLength = found ? found.pool.length + romancePool(0, found.tier, 'none').length : 1;
  const draw = found ? (found.index + 0.5) / poolLength : 0;

  it('ships at least one within a spin of スタート, so the mechanic exists', () => {
    expect(found).not.toBeNull();
  });

  it('applies others to every other player, and effects to the lander', () => {
    if (!found?.event.others) throw new Error('no interaction event in reach');
    const state = spin(createLife(['a', 'b', 'c']), found.square, draw);

    expect(state.last?.event).toBe(found.event);
    expect(state.players[0].stats).toEqual(applyEffects(START_STATS, found.event.effects));
    expect(state.players[1].stats).toEqual(applyEffects(START_STATS, found.event.others));
    expect(state.players[2].stats).toEqual(applyEffects(START_STATS, found.event.others));
  });

  it('moves nobody but the lander', () => {
    if (!found) throw new Error('no interaction event in reach');
    const state = spin(createLife(['a', 'b']), found.square, draw);

    expect(state.players[1].position).toBe(0);
    expect(state.players[1].goal).toBe(false);
  });

  it('reaches a player already parked on ゴール', () => {
    if (!found?.event.others) throw new Error('no interaction event in reach');
    const base = createLife(['a', 'b']);
    const parked: LifeState = {
      ...base,
      players: base.players.map((p, i) =>
        i === 1 ? { ...p, position: GOAL_INDEX, goal: true } : p,
      ),
    };
    const state = spin(parked, found.square, draw);

    expect(state.players[1].stats).toEqual(applyEffects(START_STATS, found.event.others));
  });

  it('does nothing extra when the drawn event has no others', () => {
    if (!found) throw new Error('no interaction event in reach');
    const plain = found.pool.findIndex((event) => event.others === undefined);
    if (plain === -1) throw new Error('the pool has only interaction events');
    const state = spin(createLife(['a', 'b']), found.square, (plain + 0.5) / poolLength);

    expect(state.players[1].stats).toEqual(START_STATS);
  });

  it('is a no-op crowd with a single player', () => {
    if (!found?.event.others) throw new Error('no interaction event in reach');
    const state = spin(createLife(['あなた']), found.square, draw);

    expect(state.players).toHaveLength(1);
    expect(state.players[0].stats).toEqual(applyEffects(START_STATS, found.event.effects));
  });
});

describe('stress downgrades the landed tier', () => {
  const withStress = (state: LifeState, stress: number): LifeState => ({
    ...state,
    players: state.players.map((p, i) => (i === 0 ? { ...p, stats: { ...p.stats, stress } } : p)),
  });

  const tierAt = (stage: number, square: number) => {
    const tier = STAGES[stage].board[square].tier;
    if (tier === null) throw new Error('fixture square deals no event');
    return tier;
  };

  it('at STRESS_LIMIT the square deals one tier down, and the log says so', () => {
    const tier = tierAt(0, 2);
    const next = spin(withStress(createLife(['あなた']), STRESS_LIMIT), 2, 0.9);

    expect(next.last?.event).toBe(drawEvent(0, downgradeTier(tier), 0.9));
    expect(next.last?.tier).toBe(downgradeTier(tier));
  });

  it('below the limit the square deals its own tier', () => {
    const tier = tierAt(0, 2);
    const next = spin(withStress(createLife(['あなた']), STRESS_LIMIT - 1), 2, 0.2);

    expect(next.last?.event).toBe(drawEvent(0, tier, 0.2));
    expect(next.last?.tier).toBe(tier);
  });

  it('measures stress before the event applies, not after', () => {
    const tier = tierAt(0, 2);
    const draw = 0.6;
    const next = spin(withStress(createLife(['あなた']), STRESS_LIMIT - 1), 2, draw);

    expect(next.players[0].stats.stress).toBeGreaterThanOrEqual(STRESS_LIMIT);
    expect(next.last?.event).toBe(drawEvent(0, tier, draw));
  });

  it('terrible has nowhere lower to go', () => {
    const tier = tierAt(0, 6);
    expect(tier).toBe('terrible');

    const next = spin(withStress(createLife(['あなた']), STRESS_LIMIT), 6, 0.9);

    expect(next.last?.event).toBe(drawEvent(0, tier, 0.9));
    expect(next.last?.tier).toBe(tier);
  });

  it('downgrades a job pool the same way it downgrades a stage pool', () => {
    const hired = choose(throughStages(JOB_STAGE), 'freeter');
    const freeter = jobById('freeter');
    if (!freeter) throw new Error('freeter must exist');
    const tier = tierAt(JOB_STAGE, 2);
    const next = spin(withStress(hired, STRESS_LIMIT), 2, 0.9);

    expect(next.last?.event).toBe(drawJobEvent(freeter, downgradeTier(tier), 0.9));
  });

  it('writes no tier at all on a square that deals nothing', () => {
    const next = spin(createLife(['あなた']), 6 * 4 + 100, 0.5);

    expect(next.last?.event).toBeNull();
    expect(next.last).not.toHaveProperty('tier');
  });
});

describe('給料マス', () => {
  const paydays = (stage: number): number[] =>
    STAGES[stage].board.flatMap((square, index) => (square.payday === true ? [index] : []));

  const working = (job: string | null, position: number): LifeState => {
    const base = createLife(['あなた']);
    return {
      ...base,
      stage: JOB_STAGE,
      players: base.players.map((p) => ({ ...p, job, position, stats: { ...START_STATS } })),
    };
  };

  const salaryOf = (id: string): number => {
    const job = jobById(id);
    if (job === null) throw new Error(`no such job: ${id}`);
    return job.salary;
  };

  it('pays when the walk passes over a payday without landing on it', () => {
    const [first] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first - 1)), 2);

    expect(state.last?.to).toBe(first + 1);
    expect(state.last?.paid).toBe(salaryOf('doctor'));
  });

  it('pays when the walk lands exactly on a payday', () => {
    const [first] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first - 1)), 1);

    expect(state.last?.to).toBe(first);
    expect(state.last?.paid).toBe(salaryOf('doctor'));
  });

  it('does not pay again for the payday it is standing on', () => {
    const [first, second] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first)), second - first - 1);

    expect(state.last?.paid).toBeUndefined();
  });

  it('pays once per payday crossed when one roll clears two', () => {
    const [first, second] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first - 1)), second - first + 1);

    expect(state.last?.to).toBe(second);
    expect(state.last?.paid).toBe(salaryOf('doctor') * 2);
  });

  it('pays for the paydays crossed even when the roll is clamped at ゴール', () => {
    const last = paydays(JOB_STAGE)[paydays(JOB_STAGE).length - 1];
    const state = spin(calm(working('doctor', last - 1)), MAX_ROLL_DELTA);

    expect(state.last?.to).toBe(GOAL_INDEX);
    expect(state.last?.paid).toBe(salaryOf('doctor'));
  });

  it('pays each job its own salary', () => {
    const [first] = paydays(JOB_STAGE);
    const rich = spin(calm(working('president', first - 1)), 1);
    const poor = spin(calm(working('freeter', first - 1)), 1);

    expect(rich.last?.paid).toBe(salaryOf('president'));
    expect(poor.last?.paid).toBe(salaryOf('freeter'));
    expect(salaryOf('president')).toBeGreaterThan(salaryOf('freeter'));
  });

  it('applies the salary before the landing event', () => {
    const [first] = paydays(JOB_STAGE);
    const state = spin(calm(working('doctor', first - 1)), 2);
    const event = state.last?.event;
    if (!event) throw new Error('expected the landing to deal an event');

    expect(state.players[0].stats.money).toBe(
      applyEffects(applyEffects(START_STATS, { money: salaryOf('doctor') }), event.effects).money,
    );
  });

  it('leaves the landing square to deal its own event', () => {
    const [first] = paydays(JOB_STAGE);
    const landed = STAGES[JOB_STAGE].board[first + 1];
    const state = spin(calm(working('doctor', first - 1)), 2);

    expect(landed.tier).not.toBeNull();
    expect(state.last?.event).not.toBeNull();
  });

  it('pays nothing to a player at 社会人 with no job', () => {
    const [first] = paydays(JOB_STAGE);
    const state = spin(calm(working(null, first - 1)), 2);

    expect(state.last?.paid).toBeUndefined();
  });

  it('mints no paid field on a walk that crosses no payday', () => {
    const state = spin(calm(working('doctor', 0)), 1);

    expect(state.last !== null && 'paid' in state.last).toBe(false);
  });

  it('puts payday squares on 社会人 and nowhere else', () => {
    expect(paydays(JOB_STAGE).length).toBeGreaterThan(0);
    for (let stage = 0; stage < STAGES.length; stage++) {
      if (stage !== JOB_STAGE) expect(paydays(stage)).toEqual([]);
    }
  });
});

describe('カードマス', () => {
  const cardSquare = (stage = 0): number =>
    STAGES[stage].board.findIndex((square) => square.card === true);

  it('deals the drawn card and no event', () => {
    const square = cardSquare();
    const state = spin(createLife(['あなた']), square, 0.99);

    expect(state.players[0].cards).toEqual([drawCard(0.99, 1).id]);
    expect(state.players[0].stats).toEqual(START_STATS);
    expect(state.last?.event).toBeNull();
    expect(state.last?.bought).toBe(drawCard(0.99, 1).id);
    expect(state.last?.step).toBe(2);
  });

  it('deals nothing over a full hand', () => {
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'charm', 'aim'] })),
    };
    const state = spin(full, cardSquare(), 0.5);

    expect(state.players[0].cards).toEqual(['boots', 'charm', 'aim']);
    expect(state.last !== null && 'bought' in state.last).toBe(false);
  });

  it('marks the log handFull so the landing announces itself', () => {
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'charm', 'aim'] })),
    };
    const state = spin(full, cardSquare(), 0.5);

    expect(state.last?.handFull).toBe(true);
    expect(state.last?.event).toBeNull();
    expect(state.last?.step).toBe(2);
  });

  it('carries no handFull key when the card was actually dealt', () => {
    const state = spin(createLife(['あなた']), cardSquare(), 0.99);

    expect(state.last !== null && 'handFull' in state.last).toBe(false);
  });

  it('carries no handFull key on an ordinary landing', () => {
    const ordinary = STAGES[0].board.findIndex(
      (square) => square.card !== true && square.tier !== null,
    );
    const base = createLife(['あなた']);
    const full: LifeState = {
      ...base,
      players: base.players.map((p) => ({ ...p, cards: ['boots', 'charm', 'aim'] })),
    };
    const state = spin(full, ordinary, 0.5);

    expect(state.last !== null && 'handFull' in state.last).toBe(false);
  });
});

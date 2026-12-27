import {
  createLife,
  JOB_STAGE,
  JOBS,
  type LifeAction,
  type LifeState,
  parseLifeState,
  REST_STRESS_MIN,
  reduce,
  STAGES,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';

const EVENT_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier !== null);
const QUIET_ROLL = STAGES[0].board.findIndex((square, at) => at > 0 && square.tier === null);
const OPEN_JOB = JOBS.find((job) => !job.degree && job.requirement === null);

function match(): LifeState {
  return createLife(['あか', 'あお', 'きい']);
}

function withCurrent(state: LifeState, change: (stats: LifeState['players'][number]) => object) {
  return {
    ...state,
    players: state.players.map((p, i) => (i === state.turn ? { ...p, ...change(p) } : p)),
  };
}

const counted = (state: LifeState, action: LifeAction) =>
  reduce(state, action).turnCount - state.turnCount;

describe('turnCount', () => {
  it('starts every match at zero', () => {
    expect(match().turnCount).toBe(0);
  });

  it('counts a spin that lands on no event', () => {
    expect(counted(match(), { type: 'spin', roll: QUIET_ROLL, draw: 0.5 })).toBe(1);
  });

  it('counts an event spin once, when its reveal completes', () => {
    const spun = reduce(match(), { type: 'spin', roll: EVENT_ROLL, draw: 0.5 });
    const half = reduce(spun, { type: 'advance' });
    const done = reduce(half, { type: 'advance' });

    expect([spun.turnCount, half.turnCount, done.turnCount]).toEqual([0, 0, 1]);
  });

  it('counts a rest, a job choice and an exam', () => {
    const tired = withCurrent(match(), (p) => ({ stats: { ...p.stats, stress: REST_STRESS_MIN } }));
    const hiring = { ...match(), stage: JOB_STAGE };
    const testing = { ...match(), stage: UNIVERSITY_STAGE };

    expect(counted(tired, { type: 'rest' })).toBe(1);
    expect(counted(hiring, { type: 'choose', job: OPEN_JOB?.id ?? '' })).toBe(1);
    expect(counted(testing, { type: 'exam', roll: 6 })).toBe(1);
  });

  it('leaves buying and refused actions uncounted', () => {
    const rich = withCurrent(match(), (p) => ({ stats: { ...p.stats, money: 999 } }));

    expect(reduce(rich, { type: 'buy', draw: 0.5 }).seq).toBe(rich.seq + 1);
    expect(counted(rich, { type: 'buy', draw: 0.5 })).toBe(0);
    expect(counted(match(), { type: 'rest' })).toBe(0);
  });

  it('counts a turn that ends with the same player still to move', () => {
    const alone = {
      ...match(),
      players: match().players.map((p, i) => (i === 0 ? p : { ...p, goal: true })),
    };

    const spun = reduce(alone, { type: 'spin', roll: QUIET_ROLL, draw: 0.5 });

    expect(spun.turn).toBe(0);
    expect(spun.turnCount).toBe(1);
  });

  it('reads a stored state without a count as zero', () => {
    const { turnCount: _dropped, ...stored } = match();

    expect(parseLifeState(stored, 3)?.turnCount).toBe(0);
    expect(parseLifeState({ ...stored, turnCount: 7 }, 3)?.turnCount).toBe(7);
    expect(parseLifeState({ ...stored, turnCount: -1 }, 3)).toBeNull();
  });
});

describe('skip', () => {
  it('passes the turn to the next player and counts it', () => {
    const skipped = reduce(match(), { type: 'skip' });

    expect(skipped.turn).toBe(1);
    expect(skipped.turnCount).toBe(1);
    expect(skipped.seq).toBe(1);
    expect(skipped.players).toEqual(match().players);
  });

  it('does nothing while a reveal is pending or once the match is over', () => {
    const revealing = reduce(match(), { type: 'spin', roll: EVENT_ROLL, draw: 0.5 });
    const over = { ...match(), finished: true };

    expect(reduce(revealing, { type: 'skip' })).toBe(revealing);
    expect(reduce(over, { type: 'skip' })).toBe(over);
  });
});

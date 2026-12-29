import {
  createLife,
  GOAL_INDEX,
  type LifeState,
  mustChoose,
  mustExam,
  type Room,
  reduce,
} from '@aoharu/life-core';

export function roomFor(state: LifeState): Room {
  const owners = state.players.map((_, i) => `cid-${i}`);
  return {
    phase: 'playing',
    seats: owners,
    names: state.players.map((p) => p.name),
    owners,
    state,
    version: 0,
  };
}

export function spin(state: LifeState, roll: number, draw = 0, nameDraw = 0): LifeState {
  return reduce(state, { type: 'spin', roll, draw, nameDraw });
}

export function spinTimes(state: LifeState, roll: number, times: number): LifeState {
  let next = state;
  for (let i = 0; i < times; i++) next = spin(next, roll);
  return next;
}

export const SPINS_PER_STAGE = Math.ceil(GOAL_INDEX / 6);

export function advance(state: LifeState): LifeState {
  return reduce(state, { type: 'advance' });
}

export function choose(state: LifeState, job: string): LifeState {
  return reduce(state, { type: 'choose', job });
}

function employed(state: LifeState): LifeState {
  let next = state;
  while (mustChoose(next)) next = choose(next, 'freeter');
  return next;
}

export function enrolled(state: LifeState): LifeState {
  let next = state;
  while (mustExam(next)) next = reduce(next, { type: 'exam', roll: 6 });
  return next;
}

export function calm(state: LifeState): LifeState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p, stats: { ...p.stats, stress: 0 } })),
  };
}

export function throughStages(stages: number): LifeState {
  let state = createLife(['あなた']);
  for (let i = 0; i < SPINS_PER_STAGE * stages; i++) {
    state = spin(state, 6);
    if (i < SPINS_PER_STAGE * stages - 1) state = enrolled(employed(state));
  }
  return state;
}

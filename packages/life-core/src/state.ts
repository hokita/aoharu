import { advance, revealStep } from './actions/advance';
import { buyCard } from './actions/buy';
import { playCard } from './actions/card';
import { chooseJob } from './actions/choose';
import { takeExam } from './actions/exam';
import { restTurn } from './actions/rest';
import { ROULETTE_MAX } from './actions/shared';
import { skipTurn } from './actions/skip';
import { spinTurn } from './actions/spin';
import type { LifeEvent, Tier } from './board';
import type { Partner } from './romance';
import { START_STATS, type Stats } from './stats';

export { LEGACY_STEP, revealStep } from './actions/advance';
export { canBuy } from './actions/buy';
export { canPlay, cardPlayable } from './actions/card';
export { mustChoose } from './actions/choose';
export { mustExam } from './actions/exam';
export { canRest } from './actions/rest';
export { ROULETTE_MAX, SEQ_CEILING } from './actions/shared';

export interface Player {
  id: string;
  name: string;
  position: number;
  stats: Stats;
  goal: boolean;
  job: string | null;
  graduated: boolean | null;
  partner: Partner;
  partnerName: string | null;
  children: number;
  cards: string[];
  rollDelta: number;
  forcedRoll: number | null;
  shield: boolean;
}

export type RevealStep = 0 | 2;

export interface TurnLog {
  player: number;
  roll: number;
  from: number;
  to: number;
  event: LifeEvent | null;
  tier?: Tier;
  job?: string;
  exam?: { roll: number; required: number; passed: boolean };
  bought?: string;
  card?: { id: string; target?: number; left: number };
  advancedFrom: number | null;
  step: RevealStep;
  rest?: { stress: number };
  shielded?: true;
  handFull?: true;
  paid?: number;
  partnerName?: string;
  seq?: number;
}

export interface LifeState {
  players: Player[];
  turn: number;
  stage: number;
  last: TurnLog | null;
  finished: boolean;
  seq: number;
  turnCount: number;
}

export type LifeAction =
  | { type: 'spin'; roll: number; draw: number; nameDraw: number }
  | { type: 'rest' }
  | { type: 'advance' }
  | { type: 'choose'; job: string }
  | { type: 'exam'; roll: number }
  | { type: 'buy'; draw: number }
  | { type: 'play'; card: string; target?: number; face?: number }
  | { type: 'skip' };

export function createLife(names: string[]): LifeState {
  return {
    players: names.map((name, i) => ({
      id: `p${i}`,
      name,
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
    })),
    turn: 0,
    stage: 0,
    last: null,
    finished: false,
    seq: 0,
    turnCount: 0,
  };
}

export function rollRoulette(random: () => number): number {
  return Math.min(ROULETTE_MAX, Math.floor(random() * ROULETTE_MAX) + 1);
}

function applied(state: LifeState, action: LifeAction): LifeState {
  if (action.type === 'advance') return advance(state);
  if (action.type === 'rest') return restTurn(state);
  if (action.type === 'choose') return chooseJob(state, action.job);
  if (action.type === 'exam') return takeExam(state, action.roll);
  if (action.type === 'buy') return buyCard(state, action.draw);
  if (action.type === 'play') return playCard(state, action);
  if (action.type === 'skip') return skipTurn(state);
  return spinTurn(state, action);
}

const revealDone = (state: LifeState) => state.last === null || revealStep(state.last) >= 2;

function endsTurn(before: LifeState, action: LifeAction, after: LifeState): boolean {
  if (action.type === 'buy' || action.type === 'play') return false;
  if (action.type === 'spin') return revealDone(after);
  if (action.type === 'advance') return !revealDone(before) && revealDone(after);
  return true;
}

export function reduce(state: LifeState, action: LifeAction): LifeState {
  const after = applied(state, action);
  if (after === state) return state;
  return { ...after, turnCount: state.turnCount + (endsTurn(state, action, after) ? 1 : 0) };
}

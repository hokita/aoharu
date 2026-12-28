import type { Stats } from '@aoharu/life-core';
import {
  CHOOSING_SUFFIX,
  EXAM_SUFFIX,
  jobById,
  type LifeState,
  mustChoose,
  revealStep,
  STAGE_NAMES,
  STALLED_SUFFIX,
  STRESS_LIMIT,
  UNIVERSITY_STAGE,
} from '@aoharu/life-core';
import { TYPE, type TypeStep } from '../../typeScale';

const LARGE = TYPE.label;
const SMALL = TYPE.caption;

export interface TurnBanner {
  text: string;
  size: TypeStep;
  portrait: number;
}

export interface TurnInput {
  state: LifeState;
  me: number | null;
  stalled: boolean;
  waitingOn: number;
}

const SETTLED = 2;

function revealingPlayer(state: LifeState): number | null {
  const last = state.last;
  return last !== null && revealStep(last) < SETTLED ? last.player : null;
}

function bannerPlayer(state: LifeState): number {
  return revealingPlayer(state) ?? state.turn;
}

function upLine(state: LifeState, me: number, up: number): Omit<TurnBanner, 'portrait'> {
  return {
    text: me === up ? 'あなたのばん' : `${state.players[up]?.name ?? ''} のばん`,
    size: LARGE,
  };
}

function turnLine({ state, me, stalled, waitingOn }: TurnInput): Omit<TurnBanner, 'portrait'> {
  if (stalled) {
    return { text: `${state.players[waitingOn]?.name ?? ''}${STALLED_SUFFIX}`, size: SMALL };
  }
  if (me === null) return { text: 'かんせん中', size: LARGE };
  const roller = revealingPlayer(state);
  if (roller !== null) return upLine(state, me, roller);
  const up = state.players[state.turn];
  const examining = !state.finished && state.stage === UNIVERSITY_STAGE && up?.graduated == null;
  if (examining && me !== state.turn) return { text: `${up.name}${EXAM_SUFFIX}`, size: SMALL };
  if (mustChoose(state) && up != null && me !== state.turn) {
    return { text: `${up.name}${CHOOSING_SUFFIX}`, size: SMALL };
  }
  return upLine(state, me, state.turn);
}

export function turnBanner(input: TurnInput): TurnBanner {
  return {
    ...turnLine(input),
    portrait: input.stalled ? input.waitingOn : bannerPlayer(input.state),
  };
}

function seated(state: LifeState, me: number | null): me is number {
  return me !== null && me < state.players.length;
}

export function stageTitle(state: LifeState, me: number | null): string {
  const job = seated(state, me) ? jobById(state.players[me].job) : null;
  const name = STAGE_NAMES[state.stage];
  return job ? `${name}・${job.label}` : name;
}

export const STATUS_HINT = 'タップでみんなのステータス';
export const STRESS_HINT = 'ストレスで運がさがる。やすむでへらそう';

export interface StatCardView {
  stats: Stats;
  stressRatio: number;
  overLimit: boolean;
  hint: string;
}

function strainedOnTurn(state: LifeState, me: number | null): boolean {
  if (!seated(state, me) || state.finished || state.turn !== me) return false;
  return state.players[me].stats.stress >= STRESS_LIMIT;
}

export function statCardView(state: LifeState, me: number | null): StatCardView {
  const shown = seated(state, me) ? me : (state.last?.player ?? state.turn);
  const { stats } = state.players[shown];
  return {
    stats,
    stressRatio: Math.max(0, Math.min(1, stats.stress / STRESS_LIMIT)),
    overLimit: stats.stress >= STRESS_LIMIT,
    hint: strainedOnTurn(state, me) ? STRESS_HINT : STATUS_HINT,
  };
}

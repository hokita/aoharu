import { STAGE_NAMES, STALLED_SUFFIX, STRESS_LIMIT } from '../../../core/life/board';
import { EXAM_SUFFIX, UNIVERSITY_STAGE } from '../../../core/life/exam';
import { CHOOSING_SUFFIX, jobById } from '../../../core/life/jobs';
import { type LifeState, mustChoose } from '../../../core/life/state';
import type { Stats } from '../../../core/life/stats';

const LARGE = 20;
const SMALL = 14;

export interface TurnBanner {
  text: string;
  size: number;
  portrait: number;
}

export interface TurnInput {
  state: LifeState;
  me: number | null;
  stalled: boolean;
  waitingOn: number;
}

function turnLine({ state, me, stalled, waitingOn }: TurnInput): Omit<TurnBanner, 'portrait'> {
  if (stalled) {
    return { text: `${state.players[waitingOn]?.name ?? ''}${STALLED_SUFFIX}`, size: SMALL };
  }
  if (me === null) return { text: 'かんせん中', size: LARGE };
  const up = state.players[state.turn];
  const examining = !state.finished && state.stage === UNIVERSITY_STAGE && up?.graduated == null;
  if (examining && me !== state.turn) return { text: `${up.name}${EXAM_SUFFIX}`, size: SMALL };
  if (mustChoose(state) && up != null && me !== state.turn) {
    return { text: `${up.name}${CHOOSING_SUFFIX}`, size: SMALL };
  }
  return { text: me === state.turn ? 'あなたのばん' : `${up.name} のばん`, size: LARGE };
}

export function turnBanner(input: TurnInput): TurnBanner {
  return { ...turnLine(input), portrait: input.stalled ? input.waitingOn : input.state.turn };
}

function seated(state: LifeState, me: number | null): me is number {
  return me !== null && me < state.players.length;
}

export function stageTitle(state: LifeState, me: number | null): string {
  const job = seated(state, me) ? jobById(state.players[me].job) : null;
  const name = STAGE_NAMES[state.stage];
  return job ? `${name}・${job.label}` : name;
}

export interface StatCardView {
  stats: Stats;
  stressRatio: number;
  overLimit: boolean;
}

export function statCardView(state: LifeState, me: number | null): StatCardView {
  const shown = seated(state, me) ? me : (state.last?.player ?? state.turn);
  const { stats } = state.players[shown];
  return {
    stats,
    stressRatio: Math.max(0, Math.min(1, stats.stress / STRESS_LIMIT)),
    overLimit: stats.stress >= STRESS_LIMIT,
  };
}

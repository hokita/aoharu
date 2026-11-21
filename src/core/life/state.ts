import {
  downgradeTier,
  GOAL_INDEX,
  type LifeEvent,
  REST_STRESS_MIN,
  restRelief,
  STAGES,
  STRESS_LIMIT,
  type Tier,
} from './board';
import {
  billAmount,
  buyPrice,
  type Card,
  cardById,
  drawCard,
  forcedRollOf,
  HAND_CAP,
  handOf,
  MAX_ROLL_DELTA,
  rollDeltaOf,
  shieldOf,
  stressAmount,
} from './cards';
import { examPasses, examRequiredRoll, UNIVERSITY_STAGE } from './exam';
import { canChoose, JOB_STAGE, jobById } from './jobs';
import {
  childrenOf,
  heartPool,
  type Partner,
  partnerOf,
  type RomanceEvent,
  romancePool,
} from './romance';
import { applyEffects, START_STATS, type Stats } from './stats';

export interface Player {
  id: string;
  name: string;
  position: number;
  stats: Stats;
  goal: boolean;
  job: string | null;
  graduated: boolean | null;
  partner: Partner;
  children: number;
  cards: string[];
  rollDelta: number;
  forcedRoll: number | null;
  shield: boolean;
}

export type RevealStep = 0 | 1 | 2;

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
  seq?: number;
}

export interface LifeState {
  players: Player[];
  turn: number;
  stage: number;
  last: TurnLog | null;
  finished: boolean;
  seq: number;
}

export type LifeAction =
  | { type: 'spin'; roll: number; draw: number }
  | { type: 'rest' }
  | { type: 'advance' }
  | { type: 'choose'; job: string }
  | { type: 'exam'; roll: number }
  | { type: 'buy'; draw: number }
  | { type: 'play'; card: string; target?: number; face?: number };

export const ROULETTE_MAX = 6;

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
  };
}

export const SEQ_CEILING = Number.MAX_SAFE_INTEGER;

function currentSeq(state: LifeState): number {
  const seq = (state as { seq?: unknown }).seq;
  return typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0 && seq < SEQ_CEILING
    ? seq
    : 0;
}

function nextSeq(state: LifeState): number {
  const seq = currentSeq(state) + 1;
  return seq >= SEQ_CEILING ? 0 : seq;
}

export function rollRoulette(random: () => number): number {
  return Math.min(ROULETTE_MAX, Math.floor(random() * ROULETTE_MAX) + 1);
}

function nextTurn(players: Player[], from: number): number {
  for (let i = 1; i <= players.length; i++) {
    const candidate = (from + i) % players.length;
    if (!players[candidate].goal) return candidate;
  }
  return from;
}

function employed(state: LifeState, player: Player): boolean {
  if (state.stage === JOB_STAGE) return true;
  return state.stage === UNIVERSITY_STAGE && player.graduated === false;
}

export function mustChoose(state: LifeState): boolean {
  if (state.finished) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return employed(state, player) && player.job == null;
}

function chooseJob(state: LifeState, id: string): LifeState {
  if (!mustChoose(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const job = jobById(id);
  if (job === null || !canChoose(job, player.stats, player.graduated ?? null)) return state;

  const seq = nextSeq(state);
  const players = state.players.map((p, i) => (i === index ? { ...p, job: job.id } : p));
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    seq,
    last: {
      player: index,
      roll: 0,
      from: player.position,
      to: player.position,
      event: null,
      advancedFrom: null,
      step: 2,
      job: job.id,
      seq,
    },
  };
}

export function mustExam(state: LifeState): boolean {
  if (state.finished) return false;
  if (state.stage !== UNIVERSITY_STAGE) return false;

  const player = state.players[state.turn];
  return player != null && player.graduated == null;
}

function takeExam(state: LifeState, roll: number): LifeState {
  if (!mustExam(state)) return state;
  if (!Number.isInteger(roll) || roll < 1 || roll > ROULETTE_MAX) return state;

  const index = state.turn;
  const player = state.players[index];
  const required = examRequiredRoll(player.stats.smart);
  const passed = examPasses(player.stats.smart, roll);

  const seq = nextSeq(state);
  const players = state.players.map((p, i) =>
    i === index ? { ...p, graduated: passed, job: null } : p,
  );
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    seq,
    last: {
      player: index,
      roll: 0,
      from: player.position,
      to: player.position,
      event: null,
      advancedFrom: null,
      step: 2,
      exam: { roll, required, passed },
      seq,
    },
  };
}

export function canBuy(state: LifeState): boolean {
  if (state.finished || mustChoose(state) || mustExam(state)) return false;
  if (state.last !== null && revealStep(state.last) < 2) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return handOf(player).length < HAND_CAP && player.stats.money >= buyPrice(state.stage);
}

function buyCard(state: LifeState, draw: number): LifeState {
  if (!canBuy(state)) return state;
  if (typeof draw !== 'number' || !(draw >= 0 && draw <= 1)) return state;

  const index = state.turn;
  const player = state.players[index];
  const card = drawCard(draw, state.players.length);
  const seq = nextSeq(state);
  const players = state.players.map((p, i) =>
    i === index
      ? {
          ...p,
          cards: [...handOf(p), card.id],
          stats: { ...p.stats, money: p.stats.money - buyPrice(state.stage) },
        }
      : p,
  );
  return {
    ...state,
    players,
    seq,
    last: {
      player: index,
      roll: 0,
      from: player.position,
      to: player.position,
      event: null,
      advancedFrom: null,
      step: 2,
      bought: card.id,
      seq,
    },
  };
}

export function cardPlayable(state: LifeState, player: Player, card: Card): boolean {
  if (card.kind === 'attack') return state.players.length >= 2;
  if (card.id === 'charm') return !shieldOf(player);
  if (card.id === 'boots') return rollDeltaOf(player) < MAX_ROLL_DELTA;
  return true;
}

export function canPlay(state: LifeState): boolean {
  if (state.finished || mustChoose(state) || mustExam(state)) return false;
  if (state.last !== null && revealStep(state.last) < 2) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return handOf(player).some((id) => {
    const card = cardById(id);
    return card !== null && cardPlayable(state, player, card);
  });
}

function playCard(
  state: LifeState,
  action: { card: string; target?: number; face?: number },
): LifeState {
  if (!canPlay(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const card = cardById(action.card);
  const at = handOf(player).indexOf(action.card);
  if (card === null || at === -1) return state;
  if (!cardPlayable(state, player, card)) return state;

  let self: Partial<Player> = {};
  let hit: Partial<Player> | null = null;
  let target: number | undefined;
  if (card.kind === 'attack') {
    target = action.target;
    if (
      typeof target !== 'number' ||
      !Number.isInteger(target) ||
      target < 0 ||
      target >= state.players.length ||
      target === index
    ) {
      return state;
    }
    const victim = state.players[target];
    if (card.id === 'mischief') {
      hit = { forcedRoll: 1 };
    } else if (card.id === 'bill') {
      const amount = billAmount(state.stage);
      self = { stats: applyEffects(player.stats, { money: amount }) };
      hit = { stats: applyEffects(victim.stats, { money: -amount }) };
    } else {
      hit = { stats: applyEffects(victim.stats, { stress: stressAmount(state.stage) }) };
    }
  } else if (card.id === 'boots') {
    self = { rollDelta: Math.min(MAX_ROLL_DELTA, rollDeltaOf(player) + 3) };
  } else if (card.id === 'charm') {
    self = { shield: true };
  } else if (card.id === 'aim') {
    const face = action.face;
    if (typeof face !== 'number' || !Number.isInteger(face) || face < 1 || face > ROULETTE_MAX) {
      return state;
    }
    if (face === forcedRollOf(player)) return state;
    self = { forcedRoll: face };
  } else {
    return state;
  }

  const hand = handOf(player);
  const cards = [...hand.slice(0, at), ...hand.slice(at + 1)];
  const seq = nextSeq(state);
  const players = state.players.map((p, i) => {
    if (i === index) return { ...p, ...self, cards };
    if (hit !== null && i === target) return { ...p, ...hit };
    return p;
  });
  return {
    ...state,
    players,
    seq,
    last: {
      player: index,
      roll: 0,
      from: player.position,
      to: player.position,
      event: null,
      advancedFrom: null,
      step: 2,
      card: { id: card.id, left: cards.length, ...(target === undefined ? {} : { target }) },
      seq,
    },
  };
}

export function canRest(state: LifeState): boolean {
  if (state.finished || mustChoose(state) || mustExam(state)) return false;
  if (state.last !== null && revealStep(state.last) < 2) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return player.stats.stress >= REST_STRESS_MIN;
}

function restTurn(state: LifeState): LifeState {
  if (!canRest(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const shed = Math.min(restRelief(state.stage), player.stats.stress);

  const seq = nextSeq(state);
  const players = state.players.map((p, i) =>
    i === index ? { ...p, stats: applyEffects(p.stats, { stress: -shed }) } : p,
  );
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    seq,
    last: {
      player: index,
      roll: 0,
      from: player.position,
      to: player.position,
      event: null,
      advancedFrom: null,
      step: 2,
      rest: { stress: shed },
      seq,
    },
  };
}

export function reduce(state: LifeState, action: LifeAction): LifeState {
  if (action.type === 'advance') return advance(state);
  if (action.type === 'rest') return restTurn(state);
  if (action.type === 'choose') return chooseJob(state, action.job);
  if (action.type === 'exam') return takeExam(state, action.roll);
  if (action.type === 'buy') return buyCard(state, action.draw);
  if (action.type === 'play') return playCard(state, action);

  if (state.finished) return state;
  if (mustChoose(state)) return state;
  if (mustExam(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const forced = forcedRollOf(player);
  const roll = Math.max(1, (forced ?? action.roll) + rollDeltaOf(player));
  const to = Math.min(player.position + roll, GOAL_INDEX);
  const square = STAGES[state.stage].board[to];
  const tier =
    square.tier !== null && player.stats.stress >= STRESS_LIMIT
      ? downgradeTier(square.tier)
      : square.tier;
  const handFull = square.card === true && handOf(player).length >= HAND_CAP;
  const dealt =
    square.card === true && !handFull ? drawCard(action.draw, state.players.length) : null;
  const job = employed(state, player) ? jobById(player.job) : null;
  let paid = 0;
  if (job !== null) {
    for (let at = player.position + 1; at <= to; at++) {
      if (STAGES[state.stage].board[at]?.payday === true) paid += job.salary;
    }
  }
  let romance: RomanceEvent | null = null;
  let event: LifeEvent | null = null;
  let dealtTier: Tier | null = tier;
  const shielded = shieldOf(player) && (tier === 'bad' || tier === 'terrible');
  if (square.heart === true) {
    const pool = heartPool(state.stage, partnerOf(player));
    if (pool.length > 0) {
      const drawn = pool[Math.min(pool.length - 1, Math.floor(action.draw * pool.length))];
      romance = drawn.event;
      dealtTier = drawn.tier;
      event = { label: romance.label, effects: romance.effects };
    }
  } else if (tier && !shielded) {
    const base: LifeEvent[] = job ? job.events[tier] : STAGES[state.stage].events[tier];
    const pool: (LifeEvent | RomanceEvent)[] = [
      ...base,
      ...romancePool(state.stage, tier, partnerOf(player)),
    ];
    const drawn = pool[Math.min(pool.length - 1, Math.floor(action.draw * pool.length))];
    romance = 'sets' in drawn ? drawn : null;
    event = romance ? { label: romance.label, effects: romance.effects } : (drawn as LifeEvent);
  }
  const earned = paid > 0 ? applyEffects(player.stats, { money: paid }) : player.stats;
  const moved: Player = {
    ...player,
    position: to,
    stats: event ? applyEffects(earned, event.effects) : earned,
    goal: to === GOAL_INDEX,
    rollDelta: 0,
    forcedRoll: null,
    shield: shielded ? false : shieldOf(player),
    ...(dealt ? { cards: [...handOf(player), dealt.id] } : {}),
    ...(romance ? { partner: romance.sets, children: childrenOf(player) + romance.babies } : {}),
  };
  const others = event?.others;
  let players = state.players.map((p, i) =>
    i === index ? moved : others ? { ...p, stats: applyEffects(p.stats, others) } : p,
  );

  const allGoal = players.every((p) => p.goal);
  const advancing = allGoal && state.stage < STAGES.length - 1;
  if (advancing) {
    const arriving = state.stage + 1;
    players = players.map((p) => ({
      ...p,
      position: 0,
      goal: false,
      job: arriving === JOB_STAGE && p.graduated !== false ? null : p.job,
    }));
  }

  const seq = nextSeq(state);
  return {
    players,
    stage: advancing ? state.stage + 1 : state.stage,
    turn: advancing ? 0 : nextTurn(players, index),
    seq,
    last: {
      player: index,
      roll,
      from: player.position,
      to,
      event,
      ...(event && dealtTier ? { tier: dealtTier } : {}),
      advancedFrom: advancing ? state.stage : null,
      step: event ? 0 : 2,
      ...(shielded ? { shielded: true as const } : {}),
      ...(dealt ? { bought: dealt.id } : {}),
      ...(handFull ? { handFull: true as const } : {}),
      ...(paid > 0 ? { paid } : {}),
      seq,
    },
    finished: allGoal && state.stage === STAGES.length - 1,
  };
}

const LEGACY_STEP: RevealStep = 2;

export function revealStep(log: TurnLog): RevealStep {
  if (log === null || typeof log !== 'object') return LEGACY_STEP;

  const { step } = log as { step?: unknown };
  return step === 0 || step === 1 || step === 2 ? step : LEGACY_STEP;
}

function advance(state: LifeState): LifeState {
  const last = state.last;
  if (last === null) return state;

  const step = revealStep(last);
  if (step >= 2) return state;

  return { ...state, last: { ...last, step: (step + 1) as RevealStep } };
}

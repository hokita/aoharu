import { downgradeTier, GOAL_INDEX, type LifeEvent, STRESS_LIMIT, type Tier } from '../board';
import {
  type Card,
  drawCard,
  forcedRollOf,
  HAND_CAP,
  handOf,
  rollDeltaOf,
  shieldOf,
} from '../cards';
import { JOB_STAGE, type Job, jobById } from '../jobs';
import { childrenOf, heartPool, partnerOf, type RomanceEvent, romancePool } from '../romance';
import { STAGES } from '../stages';
import type { LifeState, Player, TurnLog } from '../state';
import { applyEffects } from '../stats';
import { mustChoose } from './choose';
import { mustExam } from './exam';
import { employed, nextSeq, nextTurn } from './shared';

interface Landing {
  event: LifeEvent | null;
  romance: RomanceEvent | null;
  tier: Tier | null;
  shielded: boolean;
}

interface Deal {
  dealt: Card | null;
  handFull: boolean;
}

function pick<T>(pool: T[], draw: number): T {
  return pool[Math.min(pool.length - 1, Math.floor(draw * pool.length))];
}

function heartLanding(state: LifeState, player: Player, draw: number, base: Landing): Landing {
  const pool = heartPool(state.stage, partnerOf(player));
  if (pool.length === 0) return base;

  const drawn = pick(pool, draw);
  const event = { label: drawn.event.label, effects: drawn.event.effects };
  return { ...base, event, romance: drawn.event, tier: drawn.tier };
}

function tierLanding(
  state: LifeState,
  player: Player,
  draw: number,
  job: Job | null,
  tier: Tier,
): Landing {
  const base: LifeEvent[] = job ? job.events[tier] : STAGES[state.stage].events[tier];
  const drawn = pick<LifeEvent | RomanceEvent>(
    [...base, ...romancePool(state.stage, tier, partnerOf(player))],
    draw,
  );
  if (!('sets' in drawn)) return { event: drawn, romance: null, tier, shielded: false };
  return {
    event: { label: drawn.label, effects: drawn.effects },
    romance: drawn,
    tier,
    shielded: false,
  };
}

function land(
  state: LifeState,
  player: Player,
  to: number,
  draw: number,
  job: Job | null,
): Landing {
  const square = STAGES[state.stage].board[to];
  const tier =
    square.tier !== null && player.stats.stress >= STRESS_LIMIT
      ? downgradeTier(square.tier)
      : square.tier;
  const shielded = shieldOf(player) && (tier === 'bad' || tier === 'terrible');
  const plain: Landing = { event: null, romance: null, tier, shielded };
  if (square.heart === true) return heartLanding(state, player, draw, plain);
  if (tier && !shielded) return tierLanding(state, player, draw, job, tier);
  return plain;
}

function deal(state: LifeState, player: Player, to: number, draw: number): Deal {
  const square = STAGES[state.stage].board[to];
  const handFull = square.card === true && handOf(player).length >= HAND_CAP;
  const dealt = square.card === true && !handFull ? drawCard(draw, state.players.length) : null;
  return { dealt, handFull };
}

function payday(state: LifeState, player: Player, to: number, job: Job | null): number {
  if (job === null) return 0;
  let paid = 0;
  for (let at = player.position + 1; at <= to; at++) {
    if (STAGES[state.stage].board[at]?.payday === true) paid += job.salary;
  }
  return paid;
}

function moveTo(
  player: Player,
  to: number,
  paid: number,
  landing: Landing,
  dealt: Card | null,
): Player {
  const { event, romance, shielded } = landing;
  const earned = paid > 0 ? applyEffects(player.stats, { money: paid }) : player.stats;
  return {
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
}

function arrive(state: LifeState, players: Player[]): Player[] | null {
  if (!players.every((p) => p.goal) || state.stage >= STAGES.length - 1) return null;

  const arriving = state.stage + 1;
  return players.map((p) => ({
    ...p,
    position: 0,
    goal: false,
    job: arriving === JOB_STAGE && p.graduated !== false ? null : p.job,
  }));
}

interface Move {
  index: number;
  from: number;
  roll: number;
  to: number;
  paid: number;
  landing: Landing;
  deal: Deal;
}

function spinLog(move: Move, advancedFrom: number | null, seq: number): TurnLog {
  const { event, tier, shielded } = move.landing;
  const { dealt, handFull } = move.deal;
  return {
    player: move.index,
    roll: move.roll,
    from: move.from,
    to: move.to,
    event,
    ...(event && tier ? { tier } : {}),
    advancedFrom,
    step: event ? 0 : 2,
    ...(shielded ? { shielded: true as const } : {}),
    ...(dealt ? { bought: dealt.id } : {}),
    ...(handFull ? { handFull: true as const } : {}),
    ...(move.paid > 0 ? { paid: move.paid } : {}),
    seq,
  };
}

function plan(state: LifeState, rolled: number, draw: number): Move {
  const index = state.turn;
  const player = state.players[index];
  const roll = Math.max(1, (forcedRollOf(player) ?? rolled) + rollDeltaOf(player));
  const to = Math.min(player.position + roll, GOAL_INDEX);
  const job = employed(state, player) ? jobById(player.job) : null;
  return {
    index,
    from: player.position,
    roll,
    to,
    paid: payday(state, player, to, job),
    landing: land(state, player, to, draw, job),
    deal: deal(state, player, to, draw),
  };
}

export function spinTurn(state: LifeState, rolled: number, draw: number): LifeState {
  if (state.finished || mustChoose(state) || mustExam(state)) return state;

  const move = plan(state, rolled, draw);
  const moved = moveTo(
    state.players[move.index],
    move.to,
    move.paid,
    move.landing,
    move.deal.dealt,
  );
  const others = move.landing.event?.others;
  const landed = state.players.map((p, i) =>
    i === move.index ? moved : others ? { ...p, stats: applyEffects(p.stats, others) } : p,
  );
  const arrived = arrive(state, landed);
  const players = arrived ?? landed;
  const seq = nextSeq(state);
  return {
    players,
    stage: arrived ? state.stage + 1 : state.stage,
    turn: arrived ? 0 : nextTurn(players, move.index),
    seq,
    last: spinLog(move, arrived ? state.stage : null, seq),
    finished: landed.every((p) => p.goal) && state.stage === STAGES.length - 1,
    turnCount: state.turnCount,
  };
}

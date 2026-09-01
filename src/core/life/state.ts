// The game's whole state, as a plain value.
//
// Nothing here is a class instance, a function, or a Phaser reference, so the
// state serializes to a Firestore document unchanged — the shape an online
// game needs. The sample runs with one player; `players` is a list because
// that is the only difference between this and the multiplayer version.

import { drawEvent, GOAL_INDEX, type LifeEvent, STAGES } from './board';
import { applyEffects, START_STATS, type Stats } from './stats';

export interface Player {
  id: string;
  name: string;
  /** Index into the current stage's board. */
  position: number;
  stats: Stats;
  goal: boolean;
}

/**
 * How far the event popup has been advanced: the card alone, the card with
 * the stat changes, then closed.
 *
 * It lives on the turn log rather than on the state because the popup is
 * drawn entirely from the log — and because `reduce` rebuilds `last` on
 * every spin, which resets it for free.
 */
export type RevealStep = 0 | 1 | 2;

/** What the last transition did. The scene animates from this. */
export interface TurnLog {
  /** Index into `players` of whoever moved. */
  player: number;
  roll: number;
  from: number;
  to: number;
  /** The event drawn on landing, or null on a square with no tier. */
  event: LifeEvent | null;
  /**
   * The stage this spin closed out, or null. Positions are already reset by
   * the time the scene reads this log, so without it the advance is
   * indistinguishable from an ordinary landing on ゴール.
   */
  advancedFrom: number | null;
  step: RevealStep;
}

export interface LifeState {
  players: Player[];
  /** Index into `players` of whoever acts next. */
  turn: number;
  /** Index into STAGES: which of the four boards is being walked. */
  stage: number;
  last: TurnLog | null;
  finished: boolean;
}

/**
 * `roll` moves the token; `draw` — a number in [0, 1) — picks the event off
 * the landing square's pool. Both are minted by the caller for the same
 * reason: see `rollRoulette`.
 *
 * `advance` carries nothing: it walks the popup one step forward, and which
 * step that is comes from the state being folded, not from the caller.
 */
export type LifeAction = { type: 'spin'; roll: number; draw: number } | { type: 'advance' };

export const ROULETTE_MAX = 6;

export function createLife(names: string[]): LifeState {
  return {
    players: names.map((name, i) => ({
      id: `p${i}`,
      name,
      position: 0,
      stats: START_STATS,
      goal: false,
    })),
    turn: 0,
    stage: 0,
    last: null,
    finished: false,
  };
}

/**
 * A roulette result, 1..ROULETTE_MAX.
 *
 * Deliberately outside `reduce`: randomness belongs to whoever *mints* the
 * action, not to whoever applies it. That leaves every transition
 * deterministic — which is what a server-authoritative game needs, where the
 * server rolls once and every client folds the same action to the same state.
 */
export function rollRoulette(random: () => number): number {
  return Math.min(ROULETTE_MAX, Math.floor(random() * ROULETTE_MAX) + 1);
}

/** The next player still short of the goal, or `from` if nobody is. */
function nextTurn(players: Player[], from: number): number {
  for (let i = 1; i <= players.length; i++) {
    const candidate = (from + i) % players.length;
    if (!players[candidate].goal) return candidate;
  }
  return from;
}

export function reduce(state: LifeState, action: LifeAction): LifeState {
  if (action.type === 'advance') return advance(state);

  // A late or duplicate spin moves no one. Deliberately not applied to
  // `advance`, as a defensive narrowing rather than one the current board
  // exercises: every stage's ゴール square has a null tier, so the spin that carries
  // the last player home always has `event: null` and is born `step: 2` —
  // `finished` never flips true while a popup is still open. A future board
  // whose goal square deals an event would need `advance` to keep working
  // here, or that popup would freeze the table with no way to close it.
  if (state.finished) return state;

  const index = state.turn;
  const player = state.players[index];
  const to = Math.min(player.position + action.roll, GOAL_INDEX);
  // The event comes off the square landed *on*, so it cannot be drawn before
  // the move is resolved — which is why the action carries a raw draw rather
  // than an event the caller picked.
  const square = STAGES[state.stage].board[to];
  const event = square.tier ? drawEvent(state.stage, square.tier, action.draw) : null;
  const moved: Player = {
    ...player,
    position: to,
    stats: event ? applyEffects(player.stats, event.effects) : player.stats,
    goal: to === GOAL_INDEX,
  };
  let players = state.players.map((p, i) => (i === index ? moved : p));

  // The stage turns over only when the *last* player reaches ゴール — early
  // finishers park there and get skipped by nextTurn until then. On the
  // final stage there is nothing to advance into: the match ends instead.
  const allGoal = players.every((p) => p.goal);
  const advancing = allGoal && state.stage < STAGES.length - 1;
  if (advancing) {
    players = players.map((p) => ({ ...p, position: 0, goal: false }));
  }

  return {
    players,
    stage: advancing ? state.stage + 1 : state.stage,
    // Player 0 opens every stage; mid-stage the turn passes as before.
    turn: advancing ? 0 : nextTurn(players, index),
    last: {
      player: index,
      roll: action.roll,
      from: player.position,
      to,
      event,
      advancedFrom: advancing ? state.stage : null,
      // A square with no event has no popup to pace, so it is born closed.
      step: event ? 0 : 2,
    },
    finished: allGoal && state.stage === STAGES.length - 1,
  };
}

/**
 * How an absent `step` reads: closed, not the card. See `revealStep`.
 *
 * A room written before this field existed can still be mid-match during a
 * rolling deploy. Its turns are dismissed *locally* by whatever old client
 * minted them — that client's bundle predates the `advance` action, so it
 * never writes one; it just tears its own popup down and moves on. Reading
 * the absence as 0 would open a *synced* popup on every new client that
 * turn reaches, on a document nobody there ever threw dice for: `canAdvance`
 * hands that client no button, `refreshSpin` disables ルーレット for as long
 * as the popup is visible, and the table wedges solid the moment it becomes
 * a new client's turn — only リセット recovers, and that throws the match
 * away. Reading absent as already-closed instead means a legacy turn shows
 * no popup at all on a new client, and play just continues; the cost is that
 * a new client misses the event card for turns an old client minted during
 * the deploy window — a visible but non-blocking degradation next to a
 * wedged match.
 */
const LEGACY_STEP: RevealStep = 2;

/**
 * `log.step`, defaulting an absent value to `LEGACY_STEP`.
 *
 * Total: never throws, whatever shape `log` is handed. It is reached from
 * `isRenderable`-adjacent defensive code — `advance`, `canAdvance`, and every
 * scene reader that used to write `?? 0` by hand — so it has to survive
 * garbage straight off the network, not just the well-typed `TurnLog` its
 * signature promises.
 */
export function revealStep(log: TurnLog): RevealStep {
  if (log === null || typeof log !== 'object') return LEGACY_STEP;

  const { step } = log as { step?: unknown };
  return step === 0 || step === 1 || step === 2 ? step : LEGACY_STEP;
}

/** Walks the popup one step forward, touching nothing else. */
function advance(state: LifeState): LifeState {
  const last = state.last;
  if (last === null) return state;

  // A legacy log reads as already-closed (see LEGACY_STEP), so this is a
  // no-op rather than an increment — there is nothing to advance on a turn
  // this device never saw open.
  const step = revealStep(last);
  if (step >= 2) return state;

  return { ...state, last: { ...last, step: (step + 1) as RevealStep } };
}

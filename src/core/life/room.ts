// The room four players share: who holds which seat, and the match running
// between them. Pure and serializable like the state it wraps — the Firestore
// document is this value and nothing else.
//
// Every transition is total: it returns the room unchanged rather than
// throwing when an action does not apply. A rejected action is normal here,
// because two devices can tap the same button at the same moment.

import { trimToCodePoints } from '../leaderboard';
import { AWARD_BONUS, type Award, awardsOf } from './awards';
import { GOAL_INDEX, STAGES, TIERS } from './board';
import { cardById, HAND_CAP, MAX_ROLL_DELTA } from './cards';
import { UNIVERSITY_STAGE } from './exam';
import { jobById } from './jobs';
import { CHILD_BONUS, childrenOf } from './romance';
import {
  canBuy,
  canPlay,
  canRest,
  createLife,
  type LifeAction,
  type LifeState,
  mustChoose,
  mustExam,
  ROULETTE_MAX,
  reduce,
  revealStep,
  SEQ_CEILING,
} from './state';
import { MAX_STAT_MAGNITUDE, STAT_KEYS, score } from './stats';

export const SEAT_COUNT = 4;

/** Seat labels, which double as player names once a match starts. */
export const SEAT_LABELS = ['P1', 'P2', 'P3', 'P4'];

export interface Room {
  phase: 'lobby' | 'playing';
  /** Length SEAT_COUNT: the clientId holding each seat, or null. */
  seats: (string | null)[];
  /**
   * Length SEAT_COUNT: the name typed by whoever holds each seat, or null.
   *
   * Parallel to `seats` rather than folded into it, because the rules can
   * bound a list's length either way but can never inspect its elements — the
   * object form would buy no validation and cost every seat helper.
   */
  names: (string | null)[];
  /** Parallel to state.players: the clientId owning each player. */
  owners: string[];
  /** Null while in the lobby. */
  state: LifeState | null;
  /**
   * Optimistic-concurrency guard, bumped only by `commitRoom`. Every
   * transition here preserves it: which write wins is not game logic.
   */
  version: number;
}

export function createRoom(): Room {
  return {
    phase: 'lobby',
    seats: Array.from({ length: SEAT_COUNT }, () => null),
    names: Array.from({ length: SEAT_COUNT }, () => null),
    owners: [],
    state: null,
    version: 0,
  };
}

/** The seat `clientId` holds, or null. Seat 0 is a real answer, not falsy. */
export function seatOf(room: Room, clientId: string): number | null {
  const seat = room.seats.indexOf(clientId);
  return seat === -1 ? null : seat;
}

/**
 * The seat player `playerIndex` came from, or null.
 *
 * The inverse of `playerIndexOf`, and the whole basis of per-seat colour:
 * `startMatch` spreads `...room`, so `seats` survives the match and player i's
 * seat is derivable without storing it twice. Total like everything else that
 * reads a snapshot — a room whose `owners` and `seats` disagree returns null,
 * and callers fall back to the player index, so the worst case is a wrong
 * colour rather than a crash inside a render.
 */
export function seatOfPlayer(room: Room, playerIndex: number): number | null {
  const clientId = room.owners[playerIndex];
  if (typeof clientId !== 'string') return null;
  if (!Array.isArray(room.seats)) return null;

  const seat = room.seats.indexOf(clientId);
  return seat === -1 ? null : seat;
}

/**
 * The longest free-text string `nameAt` and `isRenderable` accept: a player's
 * name (ten code points out of the modal) or an event's label (the longest
 * across every stage's pools is now ten code points too, e.g.
 * スポーツ推薦をつかむ). Bounded so neither can be used to blow up the
 * centred banner or the event popup, which has no wordWrap on its label.
 */
const MAX_TEXT_LENGTH = 24;

/**
 * Whether `value` exceeds that bound, measured in **code points**.
 *
 * The metric has to be the one `nameAt` clamps with, or the two disagree on
 * anything outside the BMP: 24 emoji are 24 code points but 48 UTF-16 units,
 * so a `.length` test here would reject a name `nameAt` had just declared
 * fine — the match would start and then freeze every client on the error
 * screen.
 */
function tooLong(value: string): boolean {
  return [...value].length > MAX_TEXT_LENGTH;
}

/**
 * The name held at `seat`, or null.
 *
 * Total and defensive for the same reason `isRenderable` is: `names` is lobby
 * data, and `isRenderable` validates `state.players` — which does not exist
 * yet in a lobby. So the seat row would otherwise draw whatever a rule-legal
 * write put there, and a document written before `names` existed has no array
 * at all. Clamped to MAX_TEXT_LENGTH, the same bound `isRenderable` puts on
 * `player.name`; the modal's own `sanitizeName` stops at ten code points, so
 * this only ever binds on a name that did not come from the modal.
 */
export function nameAt(room: Room, seat: number): string | null {
  const names = (room as { names?: unknown }).names;
  if (!Array.isArray(names)) return null;

  const name = names[seat];
  if (typeof name !== 'string') return null;

  const clamped = trimToCodePoints(name, MAX_TEXT_LENGTH);
  return clamped.length === 0 ? null : clamped;
}

/** `room.names` as a clean length-SEAT_COUNT array, whatever the document held. */
function nameSlots(room: Room): (string | null)[] {
  return Array.from({ length: SEAT_COUNT }, (_, seat) => nameAt(room, seat));
}

/**
 * `state.players` with any `goal` cleared that disagrees with its own
 * `position` — the exact same `state` reference when nothing needs it.
 *
 * `advance` (state.ts) only ever writes `goal: to === GOAL_INDEX`, so on any
 * document this client wrote the two never disagree and this is a no-op. A
 * document a pre-24-square client wrote mid-deploy can hold an early
 * finisher at `position: 23, goal: true` — GOAL_INDEX moved to 29 and 23
 * stopped being it. `nextTurn` and the stage's own `allGoal` check (both
 * state.ts, both reading `goal` at face value) would otherwise skip that
 * player forever and advance everyone else's stage without them.
 *
 * Cleared here, alongside the `reduce` call rather than inside it — the
 * same place `names` is normalized (see nameSlots) — so the player rejoins
 * the turn rotation and walks their remaining squares, keeping every stat
 * already earned. Halting the room instead would be safe but would destroy
 * a game already in progress over what is, from the table's point of view,
 * nothing more than a deploy.
 *
 * The early return is not an optimisation: this module's own contract is
 * that a refused transition returns the identical `state` reference (see
 * this file's header comment), and every apply* caller here feeds this
 * function's result straight into `reduce`. Building a new object
 * unconditionally would hand `reduce` a fresh reference even on a refusal,
 * so a caller comparing `before.state !== after.state` to tell "refused"
 * from "accepted" would misread every refusal as an accepted no-op change.
 */
function withCurrentGoal(state: LifeState): LifeState {
  if (state.players.every((p) => !p.goal || p.position === GOAL_INDEX)) return state;

  return {
    ...state,
    players: state.players.map((p) =>
      p.goal && p.position !== GOAL_INDEX ? { ...p, goal: false } : p,
    ),
  };
}

/**
 * Claims `seat` for `clientId`.
 *
 * A client holds at most one seat, so claiming a second releases the first —
 * otherwise a mis-tap would strand a seat only リセット could free.
 */
export function claimSeat(room: Room, seat: number, clientId: string, name: string): Room {
  if (room.phase !== 'lobby') return room;
  if (seat < 0 || seat >= SEAT_COUNT) return room;

  const holder = room.seats[seat];
  if (holder !== null && holder !== clientId) return room;

  return {
    ...room,
    seats: room.seats.map((current, index) => {
      if (index === seat) return clientId;
      return current === clientId ? null : current;
    }),
    // Reads the *old* seats to decide which name is being vacated, so a client
    // moving seats takes their name with them rather than leaving a copy
    // behind on the seat they left.
    names: nameSlots(room).map((current, index) => {
      if (index === seat) return name;
      return room.seats[index] === clientId ? null : current;
    }),
  };
}

export function releaseSeat(room: Room, clientId: string): Room {
  if (room.phase !== 'lobby') return room;
  if (seatOf(room, clientId) === null) return room;

  return {
    ...room,
    seats: room.seats.map((current) => (current === clientId ? null : current)),
    names: nameSlots(room).map((current, index) =>
      room.seats[index] === clientId ? null : current,
    ),
  };
}

/** Whether スタート should be live: a lobby with at least one player. */
export function canStart(room: Room): boolean {
  return room.phase === 'lobby' && room.seats.some((holder) => holder !== null);
}

/**
 * Opens the match.
 *
 * Claimed seats produce both arrays in seat order, so a P1 + P3 room yields
 * two players holding those seats' names. The `SEAT_LABELS` fallback is not
 * dead code: a document written before names existed, or a hand-edited one,
 * has to degrade to `P3` rather than produce a player the board cannot draw.
 * `owners` is the whole bridge between seats and players: it lives here so the
 * reducer never learns that seats exist.
 */
export function startMatch(room: Room): Room {
  if (!canStart(room)) return room;

  const claimed = room.seats
    .map((clientId, seat) => ({ clientId, seat }))
    .filter((entry): entry is { clientId: string; seat: number } => entry.clientId !== null);

  return {
    ...room,
    phase: 'playing',
    // Normalized rather than spread through: a document written before names
    // existed has no such field, and the rules require one — so a legacy
    // lobby's スタート would be rejected with nothing on screen to say why.
    names: nameSlots(room),
    owners: claimed.map((entry) => entry.clientId),
    state: createLife(claimed.map((entry) => nameAt(room, entry.seat) ?? SEAT_LABELS[entry.seat])),
  };
}

export function applySpin(room: Room, action: LifeAction): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  // names is normalized here for the same reason as in startMatch: a match
  // opened by a client from before names existed would leave every later
  // spin unwritable. `state.players` is normalized the same way, against a
  // stale `goal` (see withCurrentGoal) — a spin is the one action whose
  // reducer branch can both skip a player past ゴール (`nextTurn`) and
  // advance the whole stage without them (`allGoal`).
  return { ...room, names: nameSlots(room), state: reduce(withCurrentGoal(room.state), action) };
}

/**
 * Employs the turn player; names normalized as in `applySpin`, for the same
 * reason. Whether the choice is legal — the stage, the gate, the id — is the
 * reducer's own check, so an illegal one folds to the same room.
 */
export function applyChoose(room: Room, job: string): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  // withCurrentGoal for the same reason as applySpin: choosing a job also
  // passes the turn through `nextTurn`, which reads `goal` at face value.
  return {
    ...room,
    names: nameSlots(room),
    state: reduce(withCurrentGoal(room.state), { type: 'choose', job }),
  };
}

/** Buys for the turn player; names normalized as in `applySpin`. */
export function applyBuy(room: Room, draw: number): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'buy', draw }) };
}

/** Plays a card for the turn player; names normalized as in `applySpin`. */
export function applyPlay(
  room: Room,
  play: { card: string; target?: number; face?: number },
): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'play', ...play }) };
}

/** Rests the turn player; names normalized as in `applySpin`. */
export function applyRest(room: Room): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  // withCurrentGoal for the same reason as applySpin: a rest also passes the
  // turn through `nextTurn`, which reads `goal` at face value.
  return {
    ...room,
    names: nameSlots(room),
    state: reduce(withCurrentGoal(room.state), { type: 'rest' }),
  };
}

/**
 * Whether `clientId` may take a break right now — what puts やすむ on their
 * screen. UI gating only: the reducer re-checks everything. `isMyTurn`
 * already covers phase, state, finished, and ownership, exactly as
 * `mustChooseJob` leans on it.
 */
export function canRestNow(room: Room, clientId: string): boolean {
  if (!isMyTurn(room, clientId)) return false;
  return canRest(room.state as LifeState);
}

/**
 * Whether `clientId` may open the カード panel: their own pre-spin window —
 * the same conditions that arm ルーレット — with a card to play or the
 * price of one. UI gating only: the reducer re-checks everything.
 */
export function canUseCards(room: Room, clientId: string): boolean {
  if (!isRenderable(room) || room.state === null) return false;
  if (room.owners[room.state.turn] !== clientId) return false;
  const last = room.state.last;
  if (last !== null && revealStep(last) < 2) return false;
  return canPlay(room.state) || canBuy(room.state);
}

/**
 * Throws for the turn player's degree; names normalized as in `applySpin`,
 * for the same reason. Whether the throw is legal — the stage, the flag, the
 * face — is the reducer's own check, so an illegal one folds to the same room.
 */
export function applyExam(room: Room, roll: number): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  // withCurrentGoal for the same reason as applySpin: an exam also passes
  // the turn through `nextTurn`, which reads `goal` at face value.
  return {
    ...room,
    names: nameSlots(room),
    state: reduce(withCurrentGoal(room.state), { type: 'exam', roll }),
  };
}

/**
 * Whether `clientId` owes the room a job choice right now — what opens the
 * modal. `isMyTurn` already covers phase, state, finished, and ownership.
 */
export function mustChooseJob(room: Room, clientId: string): boolean {
  if (!isMyTurn(room, clientId)) return false;
  return mustChoose(room.state as LifeState);
}

/**
 * Whether `clientId` owes the room an exam right now — what opens the modal.
 * `isMyTurn` already covers phase, state, finished, and ownership.
 */
export function mustExamNow(room: Room, clientId: string): boolean {
  if (!isMyTurn(room, clientId)) return false;
  return mustExam(room.state as LifeState);
}

/**
 * Walks the open event popup one step forward for everyone.
 *
 * `names` is normalized here for the same reason as in `applySpin`: a match
 * opened by a client from before names existed would leave every later write
 * unwritable.
 */
export function applyAdvance(room: Room): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, names: nameSlots(room), state: reduce(room.state, { type: 'advance' }) };
}

/**
 * Whether `clientId` may advance the event popup right now.
 *
 * Deliberately not `isMyTurn`: by the time a popup is up, `turn` has already
 * moved to the next player, so the player who threw the dice is precisely the
 * one `isMyTurn` answers false for. Total and defensive like its neighbours —
 * it reads a snapshot straight off the network.
 *
 * A legacy log with no `step` reads as closed via `revealStep`, so this is
 * false for it — nobody, not even the thrower, can advance a turn an old
 * client minted. That client dismissed its own popup locally and will never
 * write an `advance`; treating the log as open (step 0) would instead grant
 * the button to the one client that can never legally use it.
 */
export function canAdvance(room: Room, clientId: string): boolean {
  if (room.phase !== 'playing' || room.state === null) return false;

  const last = room.state.last;
  if (last === null || last === undefined) return false;
  if (revealStep(last) >= 2) return false;

  return room.owners[last.player] === clientId;
}

/**
 * A fresh lobby that carries `version` forward.
 *
 * Returning `createRoom()` alone would reset the version to 0, and every
 * later commit would fail its guard against the stored document. This is the
 * one trap in this module.
 */
export function resetRoom(room: Room): Room {
  return { ...createRoom(), version: room.version };
}

/**
 * Whether a snapshot should pull the lobby onto the board.
 *
 * A finished match stays in the document until someone presses リセット, and
 * following one would make the lobby unreachable: every visit to 人生ゲーム
 * would land on the last match's result panel, with the seat rows visible to
 * nobody.
 *
 * Only a match the board could actually draw can be judged finished, so the
 * flag is read through `isRenderable`. Everything else about a `playing` room
 * — a state that is null, missing, a primitive, malformed, or written before
 * the flag existed — stays the board's business, `finished: true` or not:
 * `isRenderable` and the notice behind it are the one place a corrupt room
 * surfaces, and keeping it here would swallow it in a lobby that says nothing
 * about it. Delegating also inherits that predicate's contract: total, never
 * throwing, whatever comes off the network.
 */
export function isMatchLive(room: Room): boolean {
  if (room.phase !== 'playing') return false;
  if (!isRenderable(room)) return true;

  // isRenderable being true guarantees a well-shaped, non-null state.
  return (room.state as LifeState).finished !== true;
}

/** Whether `clientId` may spin right now. */
export function isMyTurn(room: Room, clientId: string): boolean {
  if (room.phase !== 'playing' || room.state === null) return false;
  if (room.state.finished) return false;

  return room.owners[room.state.turn] === clientId;
}

/** The player index `clientId` owns, or null. Player 0 is a real answer, not falsy. */
export function playerIndexOf(room: Room, clientId: string): number | null {
  const index = room.owners.indexOf(clientId);
  return index === -1 ? null : index;
}

/**
 * The largest family isRenderable accepts. A match runs a few dozen spins
 * per player, so a count anywhere near this can only be a fabricated write.
 */
const MAX_CHILDREN = 99;

/**
 * Whether `room` carries a state the board can actually draw.
 *
 * Firestore rules bound the document's shape but cannot iterate `state.players`
 * or inspect `state.last` field by field, so a malformed-but-rule-legal write
 * can still reach every connected client — crashing `syncTokens`,
 * `renderStats`'s player lookup, or the animation path that replays `last`
 * (`playTurn` / `walk` / `reveal` / `renderEffects`), the last of which runs
 * inside a Phaser tween/timer callback and would stop the whole game loop,
 * not just the board. This is the second layer: it receives untrusted data
 * straight off the network, so it is total and defensive — it must never
 * throw, whatever `room` is, rather than trust the type it's declared to
 * take.
 */
export function isRenderable(room: Room): boolean {
  if (room === null || typeof room !== 'object') return false;
  if (room.phase !== 'playing') return false;

  const state = room.state;
  if (state === null || typeof state !== 'object') return false;

  const players = (state as { players?: unknown }).players;
  if (!Array.isArray(players)) return false;
  if (players.length < 1 || players.length > SEAT_COUNT) return false;

  // owners is state.players's parallel array (see startMatch); a mismatch
  // lets one client read another's slot, including out of bounds.
  const owners = room.owners;
  if (!Array.isArray(owners) || owners.length !== players.length) return false;

  for (const player of players) {
    if (typeof player !== 'object' || player === null) return false;
    const p = player as { position?: unknown; stats?: unknown; name?: unknown };

    if (
      typeof p.position !== 'number' ||
      !Number.isInteger(p.position) ||
      p.position < 0 ||
      p.position > GOAL_INDEX
    ) {
      return false;
    }

    if (typeof p.stats !== 'object' || p.stats === null || Array.isArray(p.stats)) return false;
    // {} passes "is an object", and Object.values({}).every(...) on an empty
    // array is vacuously true — score() would then sum over undefined keys
    // into NaN, and saveBest persists that over a real local best. Requiring
    // every STAT_KEYS entry by name closes that, and bounding magnitude
    // closes the sibling case where every value is individually finite but
    // their sum overflows to Infinity.
    const stats = p.stats as Record<string, unknown>;
    if (
      !STAT_KEYS.every(
        (key) =>
          typeof stats[key] === 'number' &&
          Number.isFinite(stats[key]) &&
          Math.abs(stats[key] as number) <= MAX_STAT_MAGNITUDE,
      )
    ) {
      return false;
    }

    if (typeof p.name !== 'string' || p.name.length === 0 || tooLong(p.name)) {
      return false;
    }

    // Absent is legal — a document from before jobs existed — and null is
    // school. Anything else must name a real job: the scene draws its label
    // and the reducer draws from its pools. jobById is total over garbage.
    const job = (p as { job?: unknown }).job;
    if (job !== undefined && job !== null && jobById(job) === null) return false;

    // Absent is legal — a document from before 大学 existed — and null is
    // "has not sat the exam". Anything else must be a plain boolean: the
    // job modal gates three careers on it.
    const graduated = (p as { graduated?: unknown }).graduated;
    if (graduated !== undefined && graduated !== null && typeof graduated !== 'boolean') {
      return false;
    }

    // Card fields: absent is legal (a pre-cards document); present must be
    // well-shaped — the hand is drawn as buttons and the modifiers feed
    // straight into movement arithmetic.
    const cards = (p as { cards?: unknown }).cards;
    if (cards !== undefined) {
      if (!Array.isArray(cards) || cards.length > HAND_CAP) return false;
      if (!cards.every((id) => cardById(id) !== null)) return false;
    }
    // The bound here is MAX_ROLL_DELTA, not MAX_STAT_MAGNITUDE: playCard's
    // boots branch mints `rollDeltaOf(player) + 3`, and an accepted value
    // must stay one that `+ 3` can still land inside this same check — the
    // seq invariant fixed in isRenderable applies here too.
    const rollDelta = (p as { rollDelta?: unknown }).rollDelta;
    if (
      rollDelta !== undefined &&
      (typeof rollDelta !== 'number' ||
        !Number.isInteger(rollDelta) ||
        Math.abs(rollDelta) > MAX_ROLL_DELTA)
    ) {
      return false;
    }
    const forcedRoll = (p as { forcedRoll?: unknown }).forcedRoll;
    if (
      forcedRoll !== undefined &&
      forcedRoll !== null &&
      (typeof forcedRoll !== 'number' ||
        !Number.isInteger(forcedRoll) ||
        forcedRoll < 1 ||
        forcedRoll > ROULETTE_MAX)
    ) {
      return false;
    }
    const shield = (p as { shield?: unknown }).shield;
    if (shield !== undefined && typeof shield !== 'boolean') return false;

    // Absent is legal — a document from before romance existed — but a
    // present standing must be one the reducer writes: `romancePool` keys
    // eligibility off it, and a garbage value would silently offer nothing.
    const partner = (p as { partner?: unknown }).partner;
    if (
      partner !== undefined &&
      partner !== 'none' &&
      partner !== 'dating' &&
      partner !== 'married'
    ) {
      return false;
    }

    // Bounded like `stats`: the scene repeats a 👶 per child and rankPlayers
    // multiplies the count, so a rule-legal write must not smuggle in an
    // absurd or non-integer one. No real match approaches the bound.
    const children = (p as { children?: unknown }).children;
    if (children !== undefined) {
      if (typeof children !== 'number' || !Number.isInteger(children)) return false;
      if (children < 0 || children > MAX_CHILDREN) return false;
    }
  }

  const turn = (state as { turn?: unknown }).turn;
  if (typeof turn !== 'number' || !Number.isInteger(turn)) return false;
  if (turn < 0 || turn >= players.length) return false;

  // Which of the stage boards the room is walking. Bounded like `position`:
  // the scene indexes STAGES with it on every paint, and a document written
  // before stages existed has no such field at all — that room lands on the
  // error state, where リセット recovers it.
  const stage = (state as { stage?: unknown }).stage;
  if (typeof stage !== 'number' || !Number.isInteger(stage)) return false;
  if (stage < 0 || stage >= STAGES.length) return false;

  // The match's monotonic log-sequence counter. Absent is legal — a
  // document written before this field existed — but a present value must
  // be one `reduce`'s own minting could actually have produced: a real,
  // non-negative integer under SEQ_CEILING. That bound is not "one short of
  // the reducer's own ceiling" the way it used to be: `reduce` now wraps the
  // top value to 0 rather than incrementing past it (see `SEQ_CEILING` and
  // `nextSeq` in state.ts), so this range is exactly what the reducer can
  // produce — every value in it has a defined successor, the wrapped one
  // included, and this predicate needs no headroom held back for `+ 1`.
  const seq = (state as { seq?: unknown }).seq;
  if (seq !== undefined) {
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0 || seq >= SEQ_CEILING) {
      return false;
    }
  }

  // 大学 does deal jobs — to whoever the exam turned away — but never to a
  // player whose `graduated` was never written, because `mustExam` holds
  // every spin until it is. So a room standing on 大学 whose employed player
  // has no such key cannot have been written by this bundle. It is a 社会人
  // room from before 大学 was inserted, when this same stored index meant
  // the stage after this one.
  //
  // Following it would be silent rather than loud: `graduated` is absent on
  // such a document, which `mustExam` reads as "has not sat the exam", so
  // players years into a career would sit an entrance exam, draw their
  // profession's events on a student's board, and then walk 社会人 a second
  // time — with nothing on screen to say anything was wrong. Refusing it
  // routes them to the error banner and リセット instead, which is the only
  // recovery this document has. A legacy room that had *just* reached 社会人
  // with nobody employed yet is indistinguishable from a genuine 大学 room
  // and is let through: its players simply gain a stage, which is coherent.
  // The job alone is not enough to condemn the room, and this is the whole
  // subtlety: a client still running the bundle from before 大学 reads a real
  // 大学 room as 社会人, and its `mustChoose` will happily write a job into
  // it. Rejecting on the job alone would let that one stale tab strand every
  // up-to-date client on the error screen — a worse failure than the one this
  // guard exists to catch, and triggered by a third party. It would now also
  // condemn every legitimate room holding a player who failed the exam and
  // took a job on the spot.
  //
  // `graduated` separates them. Every room this bundle creates carries the
  // key from `createLife` (as null), and the old bundle's `chooseJob` spreads
  // `...p`, so the key survives its write. Only a document written before
  // 大学 existed lacks it entirely.
  if (stage === UNIVERSITY_STAGE) {
    for (const player of players) {
      const p = player as { job?: unknown; graduated?: unknown };
      if (p.job != null && p.graduated === undefined) return false;
    }
  }

  // `last` drives the whole animation path — LifeScene reads it for whom to
  // move, where from/to, and what popped up — so it needs the same scrutiny
  // as `players`, not just "is a map".
  const last = (state as { last?: unknown }).last;
  if (last !== null) {
    if (typeof last !== 'object') return false;
    const l = last as {
      player?: unknown;
      roll?: unknown;
      from?: unknown;
      to?: unknown;
      event?: unknown;
      advancedFrom?: unknown;
      step?: unknown;
    };

    if (
      typeof l.player !== 'number' ||
      !Number.isInteger(l.player) ||
      l.player < 0 ||
      l.player >= players.length
    ) {
      return false;
    }
    if (typeof l.roll !== 'number' || !Number.isFinite(l.roll)) return false;
    if (
      typeof l.from !== 'number' ||
      !Number.isInteger(l.from) ||
      l.from < 0 ||
      l.from > GOAL_INDEX
    ) {
      return false;
    }
    if (typeof l.to !== 'number' || !Number.isInteger(l.to) || l.to < 0 || l.to > GOAL_INDEX) {
      return false;
    }
    // walk() only ever hops forward one tile at a time; a `to` behind
    // `from` would still be individually in-bounds but fly the token off
    // the board looking for a path that doesn't exist.
    if (l.to < l.from) return false;

    // The scene sequences the stage-advance splash off this field, so it
    // gets the same scrutiny as the rest of the log.
    const advancedFrom = l.advancedFrom;
    if (advancedFrom !== null) {
      if (
        typeof advancedFrom !== 'number' ||
        !Number.isInteger(advancedFrom) ||
        advancedFrom < 0 ||
        advancedFrom >= STAGES.length
      ) {
        return false;
      }
    }

    if (l.event !== null) {
      if (typeof l.event !== 'object') return false;
      const e = l.event as { label?: unknown; effects?: unknown };
      if (typeof e.label !== 'string' || e.label.length === 0 || tooLong(e.label)) {
        return false;
      }
      if (typeof e.effects !== 'object' || e.effects === null || Array.isArray(e.effects)) {
        return false;
      }
      // renderEffects draws every present value straight into the popup via
      // String(delta) — total, so this cannot reopen the crash vector, but
      // an unbounded value (Firestore allows a value up to ~1MiB) would
      // still be drawn on every client, the same reasoning that bounds
      // player.name and event.label above.
      const effects = e.effects as Record<string, unknown>;
      if (
        !Object.values(effects).every(
          (value) =>
            typeof value === 'number' &&
            Number.isFinite(value) &&
            Math.abs(value) <= MAX_STAT_MAGNITUDE,
        )
      ) {
        return false;
      }

      // `others` is drawn on every client exactly as `effects` is — the
      // popup's みんな line — so its values carry the same bounds. Optional
      // on purpose: most events, and every event written before interaction
      // events existed, have no such key.
      const others = (e as { others?: unknown }).others;
      if (others !== undefined) {
        if (typeof others !== 'object' || others === null || Array.isArray(others)) return false;
        if (
          !Object.values(others).every(
            (value) =>
              typeof value === 'number' &&
              Number.isFinite(value) &&
              Math.abs(value) <= MAX_STAT_MAGNITUDE,
          )
        ) {
          return false;
        }
      }
    }

    // Absent is legal — every log from before stress downgrades existed —
    // but a present tier must be one the theme knows: the scene indexes
    // TIER_THEME with it on every paint, so a rule-legal `tier: "bogus"`
    // would throw inside the render path and freeze every client.
    const tier = (l as { tier?: unknown }).tier;
    if (tier !== undefined && !(TIERS as readonly unknown[]).includes(tier)) return false;

    // Absent is legal: a match already in progress when the step shipped has
    // no `step`, and rejecting it would freeze every client on the error
    // banner mid-match. `revealStep` reads it as closed (2), not the card —
    // see that function's own comment for why.
    if (l.step !== undefined) {
      if (typeof l.step !== 'number' || !Number.isInteger(l.step)) return false;
      if (l.step < 0 || l.step > 2) return false;
    }

    // This log's own stamp from the match's monotonic sequence. Absent is
    // legal, exactly like `step` above — a document written before this
    // field existed — but a present value gets the same scrutiny as
    // `state.seq`, ceiling included.
    const logSeq = (l as { seq?: unknown }).seq;
    if (logSeq !== undefined) {
      if (
        typeof logSeq !== 'number' ||
        !Number.isSafeInteger(logSeq) ||
        logSeq < 0 ||
        logSeq >= SEQ_CEILING
      ) {
        return false;
      }
    }

    // A choose log names the job it granted; the splash draws that job's
    // label, so it gets the same scrutiny as player.job above.
    const logJob = (l as { job?: unknown }).job;
    if (logJob !== undefined && logJob !== null && jobById(logJob) === null) return false;

    // An exam log names the throw the splash draws — roll and required go
    // straight into text — so it gets the same scrutiny as `last.job`.
    const logExam = (l as { exam?: unknown }).exam;
    if (logExam !== undefined && logExam !== null) {
      if (typeof logExam !== 'object') return false;
      const face = (value: unknown): boolean =>
        typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= ROULETTE_MAX;
      const ex = logExam as { roll?: unknown; required?: unknown; passed?: unknown };
      if (!face(ex.roll) || !face(ex.required) || typeof ex.passed !== 'boolean') return false;
    }

    // A play log names the card and victim the splash draws; a buy (or a
    // カードマス landing) names what joined the hand. Bounded like `job`.
    const logCard = (l as { card?: unknown }).card;
    if (logCard !== undefined && logCard !== null) {
      if (typeof logCard !== 'object') return false;
      const c = logCard as { id?: unknown; target?: unknown; left?: unknown };
      if (cardById(c.id) === null) return false;
      if (
        typeof c.left !== 'number' ||
        !Number.isInteger(c.left) ||
        c.left < 0 ||
        c.left >= HAND_CAP
      ) {
        return false;
      }
      if (
        c.target !== undefined &&
        (typeof c.target !== 'number' ||
          !Number.isInteger(c.target) ||
          c.target < 0 ||
          c.target >= players.length)
      ) {
        return false;
      }
    }
    // A rest log names the stress it shed; the splash draws that number, so
    // it is bounded like every other value that reaches the screen — and,
    // being a magnitude the reducer only ever mints from `restRelief` and a
    // player's own stress, a whole non-negative one.
    const logRest = (l as { rest?: unknown }).rest;
    if (logRest !== undefined && logRest !== null) {
      if (typeof logRest !== 'object') return false;
      const shed = (logRest as { stress?: unknown }).stress;
      if (
        typeof shed !== 'number' ||
        !Number.isInteger(shed) ||
        shed < 0 ||
        shed > MAX_STAT_MAGNITUDE
      ) {
        return false;
      }
    }

    const bought = (l as { bought?: unknown }).bought;
    if (bought !== undefined && cardById(bought) === null) return false;
    const logShielded = (l as { shielded?: unknown }).shielded;
    if (logShielded !== undefined && logShielded !== true) return false;
    // The full-hand カードマス marker. Bounded exactly like `shielded`: the
    // reducer only ever mints it as the literal `true`, and the scene keys a
    // splash off it.
    const logHandFull = (l as { handFull?: unknown }).handFull;
    if (logHandFull !== undefined && logHandFull !== true) return false;
    // The 給料マス total. Bounded exactly like `rest.stress`, and for the same
    // reason: the splash prints this number, and the reducer only ever mints
    // it by summing a job's own salary over the squares a walk crossed — so a
    // whole, non-negative magnitude.
    const logPaid = (l as { paid?: unknown }).paid;
    if (
      logPaid !== undefined &&
      (typeof logPaid !== 'number' ||
        !Number.isInteger(logPaid) ||
        logPaid < 0 ||
        logPaid > MAX_STAT_MAGNITUDE)
    ) {
      return false;
    }
  }

  return true;
}

/** One line of the final standings. */
export interface Standing {
  name: string;
  index: number;
  total: number;
  /**
   * The categories this player led, in AWARDS order — carried here rather
   * than recomputed by the caller so the bonus counted into `total` and the
   * badges drawn beside the name are the same list.
   */
  awards: Award[];
}

/**
 * Final standings: descending by score, ties broken by ascending player index.
 * The family counts: each child is CHILD_BONUS on top of the six stats, like
 * the real 人生ゲーム's pegs. `childrenOf` reads a legacy document as
 * childless rather than throwing.
 *
 * The category awards count too, at AWARD_BONUS each — which is what keeps a
 * specialised life worth playing: a run that went all-in on 芸術 loses the
 * six-stat race and still leaves with something. `awardsOf` breaks its own
 * ties by ascending player index, the same rule the sort below does, so no
 * two clients can disagree about who took what.
 */
export function rankPlayers(state: LifeState): Standing[] {
  const taken = awardsOf(state.players);
  return state.players
    .map((player, index) => {
      const awards = taken[index] ?? [];
      return {
        name: player.name,
        index,
        total: score(player.stats) + CHILD_BONUS * childrenOf(player) + AWARD_BONUS * awards.length,
        awards,
      };
    })
    .sort((a, b) => b.total - a.total || a.index - b.index);
}

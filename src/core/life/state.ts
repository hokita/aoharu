// The game's whole state, as a plain value.
//
// Nothing here is a class instance, a function, or a Phaser reference, so the
// state serializes to a Firestore document unchanged — the shape an online
// game needs. The sample runs with one player; `players` is a list because
// that is the only difference between this and the multiplayer version.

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
  /** Index into the current stage's board. */
  position: number;
  stats: Stats;
  goal: boolean;
  /** The job chosen at 就職, or null through school. */
  job: string | null;
  /** Set by the exam at 大学; nullish until then, and on a legacy document. */
  graduated: boolean | null;
  /** Where the heart stands. Absent on a legacy document; read via partnerOf. */
  partner: Partner;
  /** How many 👶 the family has. Absent on a legacy document; read via childrenOf. */
  children: number;
  /** Card ids in hand, ≤ HAND_CAP. Absent on a legacy document; read via handOf. */
  cards: string[];
  /** Pending spin bonus from スピードくつ. Absent on a legacy document; read via rollDeltaOf. */
  rollDelta: number;
  /** Pending forced face from ねらいうち/いじわる. Absent on a legacy document; read via forcedRollOf. */
  forcedRoll: number | null;
  /** おまもり armed. Absent on a legacy document; read via shieldOf. */
  shield: boolean;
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
   * The tier `event` was drawn from — present exactly when `event` is
   * (never `undefined`-valued: Firestore rejects that). Stored rather than
   * recomputed from the square because stress can downgrade it (see the
   * spin branch), and the scene must color the popup by what was dealt,
   * not by what the board promised.
   */
  tier?: Tier;
  /**
   * The job just chosen — present only on a choose log, absent on every
   * other kind (never `undefined`-valued: Firestore rejects that).
   */
  job?: string;
  /**
   * The throw the exam at 大学 turned on — present only on an exam log,
   * absent on every other kind (never `undefined`-valued: Firestore rejects
   * that). `required` is stored rather than recomputed because the splash
   * prints it, and 賢さ can move before another client renders this log.
   */
  exam?: { roll: number; required: number; passed: boolean };
  /**
   * The card just bought (or drawn from a カードマス, on a spin log) —
   * present only when a card changed hands; absent on every other kind
   * (never `undefined`-valued: Firestore rejects that).
   */
  bought?: string;
  /**
   * The card just played — present only on a play log. `left` is how many
   * cards remain in that hand, which makes two identical back-to-back
   * plays distinct turns for `turnKind`; `target` names the victim of an
   * attack card and is absent on a self card.
   */
  card?: { id: string; target?: number; left: number };
  /**
   * The stage this spin closed out, or null. Positions are already reset by
   * the time the scene reads this log, so without it the advance is
   * indistinguishable from an ordinary landing on ゴール.
   */
  advancedFrom: number | null;
  step: RevealStep;
  /**
   * The stress this turn's やすむ shed, as a positive magnitude — present
   * only on a rest log, absent on every other kind (never `undefined`-valued:
   * Firestore rejects that).
   *
   * Stored rather than recomputed from `restRelief(stage)`, for the reason
   * `exam.required` is: the splash prints this number, the floor at zero
   * means it is not always the stage's full rate, and stress can move again
   * before another client renders this log.
   *
   * What a client from *before* やすむ makes of this log is a deliberate,
   * bounded degradation — the `LEGACY_STEP` tradeoff pointing the other way.
   * Such a client accepts the room (its `isRenderable` validates known log
   * fields and ignores unknown ones) and folds the state correctly, but its
   * `playTurn` has no rest branch, so the log falls through to the walk: it
   * throws the board's die at `roll: 0`, which `dieIcon` draws as the blank
   * face, then walks `from === to`, which moves nobody. The result is a
   * silent blank throw where the break's splash should be, and the turn ends
   * normally with every client agreeing on the state.
   *
   * The alternatives are both worse. Dressing the break up as a beat the old
   * bundle already knows means forging the field that names it — a `bought`
   * card id, a `job`, an `exam` — and its `isRenderable` rejects a `bought`
   * or `job` that names nothing real, which would wedge the very clients this
   * is meant to spare; a *real* id would leave a lie in a synced document
   * that this bundle then has to special-case forever. Gating the button on
   * every client's version needs a version handshake the room has no field
   * for. A blank die for the length of one deploy is the cheaper cost.
   */
  rest?: { stress: number };
  /** おまもり fired on this landing: the square's event was never drawn. */
  shielded?: true;
  /**
   * A カードマス dealt nothing because the lander was already holding
   * HAND_CAP cards — the square's rule, not a failure.
   *
   * Minted for the same reason `shielded` is: the landing draws no event and
   * deals no card, so without a field naming it the log is byte-for-byte an
   * empty square's, and the scene has nothing to announce. The lander and
   * every watcher then see the token hop onto the teal square and the turn
   * simply end, which reads as a broken board rather than a full hand.
   *
   * Not recomputed from the hand: `players` in this same document already
   * holds the post-landing hand, and a card played or bought before another
   * client renders this log would make that hand disagree with the landing.
   */
  handFull?: true;
  /**
   * The salary this walk collected crossing 給料マス — present only when it
   * crossed at least one, absent otherwise (never `undefined`-valued:
   * Firestore rejects that).
   *
   * The total for the whole walk, not one square's: a long roll can clear two
   * paydays, and the splash prints one number. Stored rather than recomputed,
   * for the reason `rest.stress` and `exam.required` are — the scene draws
   * this figure, and `players` in this same document already holds the
   * post-payday money, so nothing on the state can reproduce it.
   */
  paid?: number;
  /**
   * This log's position in the match's monotonic sequence — stamped once,
   * when `reduce` mints a NEW log, and never touched again by `advance`.
   * Absent on a document written before this field existed.
   *
   * `left` alone cannot separate two identical consecutive plays once a buy
   * in between is missed by a coalescing Firestore listener: both plays can
   * land on the same card id, target, and post-play hand size. `seq` can't,
   * because the missed buy still minted its own log and consumed a value —
   * see `turnKind` in ui/lifeEvent.ts, which is what actually reads this.
   */
  seq?: number;
}

export interface LifeState {
  players: Player[];
  /** Index into `players` of whoever acts next. */
  turn: number;
  /** Index into STAGES: which of the stage boards is being walked. */
  stage: number;
  last: TurnLog | null;
  finished: boolean;
  /**
   * How many NEW logs `reduce` has minted so far. Every transition that
   * mints one — spin, `buyCard`, `playCard`, `chooseJob`, `takeExam` —
   * increments this and stamps the same value onto `last.seq`; `advance`
   * touches neither, since it only walks an existing turn's reveal forward
   * rather than opening a new one. See `TurnLog.seq` for why this exists.
   */
  seq: number;
}

/**
 * `roll` moves the token; `draw` — a number in [0, 1) — picks the event off
 * the landing square's pool. Both are minted by the caller for the same
 * reason: see `rollRoulette`.
 *
 * `advance` and `rest` carry nothing, for the same reason: what each does is
 * fixed by the state being folded — the popup's next step, the stage's own
 * relief — not by the caller.
 *
 * `choose` carries only the job's id — whether the chooser qualifies is the
 * reducer's own check, so a stale or hand-built action cannot buy a job the
 * stats don't pay for.
 */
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

/**
 * The width of the range `seq` lives in: every minted value is in
 * `[0, SEQ_CEILING)`, and `nextSeq` wraps back to 0 rather than reaching this
 * value. `isRenderable` (room.ts) imports this same constant, so the reducer
 * and the validator agree on one number rather than two that could drift.
 *
 * `seq` exists so `turnKind` (ui/lifeEvent.ts) can tell two otherwise-
 * identical *neighbouring* card plays apart — the missed-buy case `TurnLog.seq`
 * documents. That only ever needs local uniqueness between adjacent turns,
 * never a globally unique id, which is exactly what a wraparound counter
 * still gives it: the two turns either side of a wrap are as distinct as any
 * other two neighbours. Set to `Number.MAX_SAFE_INTEGER` so the range holds
 * every safe integer; wrapping there instead of merely stopping short of it
 * is what makes the accepted range closed under `reduce`'s own transition —
 * see `nextSeq`. A real match reaching the wrap would need roughly 9e15
 * actions, several orders of magnitude past anything short of a
 * multi-lifetime bot.
 */
export const SEQ_CEILING = Number.MAX_SAFE_INTEGER;

/**
 * `state.seq`, defensively: a document written before this field existed has
 * no such key, and Firestore rules cannot inspect it to reject a malformed
 * value. Reading anything short of a real integer in `[0, SEQ_CEILING)` as 0
 * is what keeps every minting site's arithmetic from ever producing NaN or
 * an out-of-range value, which would fail `isRenderable` on every connected
 * client the moment it synced.
 *
 * This function cannot assume `isRenderable`'s own bound held — only a
 * forged document can carry a `seq` outside `[0, SEQ_CEILING)`, but if one
 * slipped past anyway, reading it as 0 instead of trusting it keeps this
 * function total on its own terms, the same belt this bundle already puts on
 * `rollDeltaOf`. `nextSeq`, not this function, is what wraps a legitimate top
 * value back to 0.
 */
function currentSeq(state: LifeState): number {
  const seq = (state as { seq?: unknown }).seq;
  return typeof seq === 'number' && Number.isSafeInteger(seq) && seq >= 0 && seq < SEQ_CEILING
    ? seq
    : 0;
}

/**
 * The seq to stamp on a newly minted log: `currentSeq(state) + 1`, wrapped to
 * 0 at `SEQ_CEILING` rather than incrementing past it.
 *
 * Without the wrap, whichever state happened to sit at `SEQ_CEILING - 1` —
 * the top of the range `isRenderable` accepts — would mint a successor at
 * exactly `SEQ_CEILING`, which `isRenderable` is bound to reject: an accepted
 * state has to fold into another accepted state, not into one that wedges
 * every client. Rejecting the *penultimate* value instead would not fix
 * this, only move it — whatever the new top of the accepted range was would
 * face the identical problem one step later. Wrapping is the only fix that
 * terminates the class rather than relocating it, and it is safe to make
 * because of what `seq` is actually FOR: see `SEQ_CEILING`'s own comment.
 */
function nextSeq(state: LifeState): number {
  const seq = currentSeq(state) + 1;
  return seq >= SEQ_CEILING ? 0 : seq;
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

/**
 * Whether a player draws from their job's pools rather than the stage's.
 *
 * True at 社会人, where everyone is employed — and at 大学 for a player the
 * exam turned away, who is working the year the others are studying.
 * `=== false` rather than `!== true`: only a thrown exam writes the flag,
 * and `mustExam` rejects every spin until it is written, so a nullish one
 * at 大学 means a legacy document, not a rejection. That is what keeps a
 * job written into 大学 by a pre-大学 client from dealing career events on
 * a student's board.
 */
function employed(state: LifeState, player: Player): boolean {
  if (state.stage === JOB_STAGE) return true;
  return state.stage === UNIVERSITY_STAGE && player.graduated === false;
}

/**
 * Whether the game is waiting on a job choice: the turn player is somewhere
 * a job is dealt and has none.
 *
 * 社会人 asks everyone. 大学 asks only whoever the exam turned away — the
 * degree they just missed is what 就職's own gate holds the three careers
 * behind, so what they are offered is the rest. Being asked a stage early
 * is the whole of what failing now costs and buys: the year is spent
 * working rather than studying, and 社会人 does not ask again.
 *
 * `== null` on purpose — a document from before jobs existed has no `job`
 * key at all, and its holder (on a new bundle) should choose too.
 */
export function mustChoose(state: LifeState): boolean {
  if (state.finished) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return employed(state, player) && player.job == null;
}

/** Employs the turn player. Total: a bad id or an unmet gate changes nothing. */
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
    // Born closed: the choice has its own splash, not the event popup.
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

/**
 * Whether the game is waiting on an exam: 大学, and the turn player has not
 * thrown. `== null` on purpose, exactly as `mustChoose` reads an absent
 * `job` — a document from before 大学 existed has no `graduated` key at all,
 * and its holder should sit the exam too.
 */
export function mustExam(state: LifeState): boolean {
  if (state.finished) return false;
  if (state.stage !== UNIVERSITY_STAGE) return false;

  const player = state.players[state.turn];
  return player != null && player.graduated == null;
}

/**
 * Throws for the turn player's degree. Total: a bad roll or a state not
 * waiting on an exam changes nothing.
 *
 * Whether the roll clears the bar is computed here, never carried in the
 * action — the same contract `chooseJob` holds over the stat gate, so a
 * stale or hand-built action cannot buy a degree the die did not pay for.
 */
function takeExam(state: LifeState, roll: number): LifeState {
  if (!mustExam(state)) return state;
  if (!Number.isInteger(roll) || roll < 1 || roll > ROULETTE_MAX) return state;

  const index = state.turn;
  const player = state.players[index];
  const required = examRequiredRoll(player.stats.smart);
  const passed = examPasses(player.stats.smart, roll);

  // `job: null` unconditionally: 就職 opens *from* this throw, so no job can
  // legitimately precede it. One already set can only have come from a
  // client predating 大学 — which reads this stage index as 社会人 and writes
  // a choice into it — and honouring it would be worse now than it was
  // before 大学 dealt jobs at all: on a failure `employed` would read the
  // player as already hired, skip the modal, deal that career's events on a
  // student's board, and carry a job they never chose into 社会人, degree
  // gate and all. `isRenderable` lets such a room through deliberately, so
  // the clearing has to happen here.
  const seq = nextSeq(state);
  const players = state.players.map((p, i) =>
    i === index ? { ...p, graduated: passed, job: null } : p,
  );
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    seq,
    // Born closed: the result has its own splash, not the event popup.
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

/**
 * Whether the turn player may buy a card right now: their own pre-spin
 * window, with room in the hand and money for the stage price. The same
 * gates that block a spin (入試, 就職, finished) block the shop.
 */
export function canBuy(state: LifeState): boolean {
  if (state.finished || mustChoose(state) || mustExam(state)) return false;
  // The previous turn's event popup is still open (step 0 or 1) — a buy now
  // would mint its own closed log over `state.last` and discard that reveal
  // on every client. See canUseCards in room.ts, which makes this same check
  // on the UI side; this is what makes it authoritative.
  if (state.last !== null && revealStep(state.last) < 2) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return handOf(player).length < HAND_CAP && player.stats.money >= buyPrice(state.stage);
}

/** Sells the turn player a card. Total: an illegal buy changes nothing. */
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
    // The turn does NOT pass: buying happens before the buyer's own throw.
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

/**
 * Whether つかう on `card` could change anything for `player` right now — the
 * one place that question is answered. `canPlay` skips a card this refuses
 * when deciding whether カード lights up at all, `handPanel` greys its row,
 * and `playCard` returns the state unchanged rather than eat the card: a card
 * (and the 100〜500円 it may have cost) is never spent on a no-op.
 *
 * ねらいうち is deliberately always live here. Which face it names is chosen
 * after the row is tapped, and some face always moves the throw, so the row
 * is never dead; `playCard` refuses only the single inert face — the one
 * already forced.
 *
 * スピードくつ is likewise always live in ordinary play, now that a forced
 * face composes with the delta rather than replacing it — see `reduce`.
 */
export function cardPlayable(state: LifeState, player: Player, card: Card): boolean {
  // An attack card needs someone to hit; `playCard`'s target check would
  // refuse it on a solo table regardless. This matters on a legacy solo
  // document (or one written before that fix) that already holds an attack
  // card: without it, カード would light up over a hand where every つかう is
  // inert.
  if (card.kind === 'attack') return state.players.length >= 2;
  // `shield` is a boolean, so a second おまもり has no second charge to arm.
  if (card.id === 'charm') return !shieldOf(player);
  // Only reachable off a forged document — legitimate play tops out at +9 per
  // turn — but at the bound `playCard`'s own clamp makes the +3 a no-op,
  // which is exactly what this refuses.
  if (card.id === 'boots') return rollDeltaOf(player) < MAX_ROLL_DELTA;
  return true;
}

/**
 * Whether the turn player may play a card right now: their own pre-spin
 * window with at least one card in hand that `cardPlayable` calls live. The
 * gates before it are `canBuy`'s, minus money. Unknown hand entries — junk
 * off the network — are skipped, not counted as playable.
 */
export function canPlay(state: LifeState): boolean {
  if (state.finished || mustChoose(state) || mustExam(state)) return false;
  // Same reveal gate as canBuy — see its comment.
  if (state.last !== null && revealStep(state.last) < 2) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return handOf(player).some((id) => {
    const card = cardById(id);
    return card !== null && cardPlayable(state, player, card);
  });
}

/** Plays one card from the turn player's hand. Total: illegal → unchanged. */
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
  // A play that would change nothing keeps the card in hand — see cardPlayable.
  if (!cardPlayable(state, player, card)) return state;

  // Each card resolves to a per-player patch; attack cards fill `hit` for
  // the target too. Task 6 adds the attack branch — until then attack
  // cards fall through to `return state`.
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
      // Routed through applyEffects, exactly like the ordinary event path,
      // so a forged player already sitting at MAX_STAT_MAGNITUDE cannot be
      // pushed past it into a successor isRenderable rejects — see
      // applyEffects's own comment for why this has to be the one seam every
      // stat mutation funnels through.
      const amount = billAmount(state.stage);
      self = { stats: applyEffects(player.stats, { money: amount }) };
      hit = { stats: applyEffects(victim.stats, { money: -amount }) };
    } else {
      // stressball — the deck has no other attack ids; cardById vetted it.
      hit = { stats: applyEffects(victim.stats, { stress: stressAmount(state.stage) }) };
    }
  } else if (card.id === 'boots') {
    // Clamped so an accepted rollDelta at the bound stays accepted after
    // this +3 — the same closure isRenderable's own ceiling depends on.
    self = { rollDelta: Math.min(MAX_ROLL_DELTA, rollDeltaOf(player) + 3) };
  } else if (card.id === 'charm') {
    self = { shield: true };
  } else if (card.id === 'aim') {
    const face = action.face;
    if (typeof face !== 'number' || !Number.isInteger(face) || face < 1 || face > ROULETTE_MAX) {
      return state;
    }
    // The one inert ねらいうち: naming the face いじわる (or an earlier
    // ねらいうち) already forced turns nothing.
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
    // The turn does NOT pass: cards are played before the player's own throw.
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

/**
 * Whether the turn player may take a break instead of spinning: their own
 * pre-spin window — the same gates `canBuy` and `canPlay` sit behind — with
 * stress at or over `REST_STRESS_MIN`.
 *
 * The threshold is the whole of what makes やすむ a decision rather than a
 * second button: below it there is nothing to shed, and above it the turn a
 * rest costs is paid to whoever keeps spinning. See `REST_STRESS_MIN` for why
 * it cannot stall the table.
 */
export function canRest(state: LifeState): boolean {
  if (state.finished || mustChoose(state) || mustExam(state)) return false;
  // Same reveal gate as canBuy — see its comment: a rest now would mint its
  // own closed log over `state.last` and discard that reveal on every client.
  if (state.last !== null && revealStep(state.last) < 2) return false;

  const player = state.players[state.turn];
  if (player == null) return false;
  return player.stats.stress >= REST_STRESS_MIN;
}

/**
 * Sheds the turn player's stress and passes the turn. Total: an illegal rest
 * changes nothing.
 *
 * Nobody moves, so — unlike the spin branch — there is no stage to advance
 * and no goal to reach: a rest cannot be the turn that ends a stage, because
 * the player taking it is by definition still short of ゴール.
 */
function restTurn(state: LifeState): LifeState {
  if (!canRest(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  // Floored at the stress actually carried: `score` subtracts stress, so a
  // rest that ran past zero would mint points rather than undo damage — and
  // unlike an event's own relief, this one is a move the player can reach for.
  const shed = Math.min(restRelief(state.stage), player.stats.stress);

  const seq = nextSeq(state);
  // Routed through applyEffects like every other stat mutation — see its own
  // comment for why that is the one seam they all funnel through.
  const players = state.players.map((p, i) =>
    i === index ? { ...p, stats: applyEffects(p.stats, { stress: -shed }) } : p,
  );
  return {
    ...state,
    players,
    turn: nextTurn(players, index),
    seq,
    // Born closed: the break has its own splash, not the event popup.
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

  // A late or duplicate spin moves no one. Deliberately not applied to
  // `advance`, as a defensive narrowing rather than one the current board
  // exercises: every stage's ゴール square has a null tier, so the spin that carries
  // the last player home always has `event: null` and is born `step: 2` —
  // `finished` never flips true while a popup is still open. A future board
  // whose goal square deals an event would need `advance` to keep working
  // here, or that popup would freeze the table with no way to close it.
  if (state.finished) return state;
  // 社会人 opens with a job choice; until the turn player makes one, their
  // spin is as rejected as a late or duplicate action.
  if (mustChoose(state)) return state;
  // 大学 opens with an exam; until the turn player throws, their spin is as
  // rejected as a late or duplicate action.
  if (mustExam(state)) return state;

  const index = state.turn;
  const player = state.players[index];
  const forced = forcedRollOf(player);
  // A forced face replaces the *thrown* face; the スピードくつ bonus is added on
  // top of whichever face won. `forced ?? ...` used to short-circuit the delta
  // entirely, which spent a スピードくつ played under a pending いじわる for
  // nothing — and discarded the bonus when ねらいうち followed it. The floor is
  // the same one the thrown path has always had: `board[to]` must stay a real
  // square, so a forged negative delta cannot compose a face below 1.
  const roll = Math.max(1, (forced ?? action.roll) + rollDeltaOf(player));
  const to = Math.min(player.position + roll, GOAL_INDEX);
  // The event comes off the square landed *on*, so it cannot be drawn before
  // the move is resolved — which is why the action carries a raw draw rather
  // than an event the caller picked. A player with a job draws from that
  // job's pools instead of the stage's; only 社会人 hands jobs out, so the
  // stage needs no separate check here.
  const square = STAGES[state.stage].board[to];
  // A stressed landing is unluckier than the square promises: carrying
  // STRESS_LIMIT or more onto a square drops its tier one step. Measured on
  // the stress carried *in* — the event about to apply cannot sour its own
  // draw, only the next landing's.
  const tier =
    square.tier !== null && player.stats.stress >= STRESS_LIMIT
      ? downgradeTier(square.tier)
      : square.tier;
  // カードマス deal a card, not an event — free, unlike the shop, which is
  // what the tile's promise is. A full hand walks away with nothing, and
  // `handFull` is what says so: the landing is otherwise indistinguishable
  // from an empty square on every client. See that field for why the scene
  // cannot work it out for itself.
  const handFull = square.card === true && handOf(player).length >= HAND_CAP;
  const dealt =
    square.card === true && !handFull ? drawCard(action.draw, state.players.length) : null;
  // A job only means anything at 社会人. One held earlier can only have come
  // from a client predating 大学 — which reads this stage index as 社会人 and
  // will write a choice into it — and honouring it here would deal career
  // events on a student's board.
  const job = employed(state, player) ? jobById(player.job) : null;
  // 給料マス are the one square that fires on *pass*: the walk pays for every
  // payday it crossed, then the square it stopped on deals its own event as
  // usual. The window is half-open — (from, to] — because the square being
  // left was already paid for by the turn that reached it.
  //
  // Bounded by the walk, which `to` has already clamped to ゴール, so a forged
  // roll cannot collect more paydays than the board holds. Off `job`, so it
  // needs both the stage and a chosen career: a student walking a school
  // board finds no payday to cross, and a 社会人 who somehow holds none is
  // paid nothing rather than crashing.
  let paid = 0;
  if (job !== null) {
    for (let at = player.position + 1; at <= to; at++) {
      if (STAGES[state.stage].board[at]?.payday === true) paid += job.salary;
    }
  }
  // The eligible romance events ride *behind* the base pool, so a draw that
  // used to land a base event still lands the same one — only the top of the
  // range reaches romance. Which events are eligible reads the player's own
  // standing, so the merged pool is as deterministic as the base one. The
  // whole draw reads `tier`, not `square.tier`: a stressed landing deals its
  // downgraded pools — romance eligibility included.
  let romance: RomanceEvent | null = null;
  let event: LifeEvent | null = null;
  // The tier the log records. Usually the square's own (downgraded or not),
  // but a ハートマス has none and borrows the drawn romance's instead, so the
  // popup still colours a heartbreak as the disaster it is.
  let dealtTier: Tier | null = tier;
  // おまもり blocks the tier about to be dealt, not the event it would have
  // drawn: a bad-or-terrible landing is turned away before anything comes
  // out of the pool, and is consumed doing it.
  //
  // `tier`, not `square.tier`, on purpose — stress downgrades a landing, so
  // a good square can deal a bad event, and the charm is exactly what the
  // player bought to be spared that one. Reading the square's promise
  // instead would leave the charm inert on the landing it most needs to
  // eat, and spend it on a bad square that stress had already soured past
  // what it blocks.
  const shielded = shieldOf(player) && (tier === 'bad' || tier === 'terrible');
  // ハートマス deal romance and nothing else: one pool holding every event
  // the player's standing qualifies for, across all four tiers at once. The
  // square has no tier of its own, which is the whole of how it differs from
  // the merged pool below — stress has nothing to downgrade and おまもり
  // nothing to block, so neither touches this landing. An empty pool (a
  // standing with no romance left to deal) lands like an endpoint.
  if (square.heart === true) {
    const pool = heartPool(state.stage, partnerOf(player));
    if (pool.length > 0) {
      // Clamped like every other draw off the network: exactly 1 would
      // otherwise index past the pool.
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
    // Clamped like drawEvent, and for the same reason: a draw of exactly 1
    // off the network would otherwise index past the pool.
    const drawn = pool[Math.min(pool.length - 1, Math.floor(action.draw * pool.length))];
    romance = 'sets' in drawn ? drawn : null;
    // requires/sets/babies are pool bookkeeping; the log — and so the
    // Firestore document — carries only what the popup draws.
    event = romance ? { label: romance.label, effects: romance.effects } : (drawn as LifeEvent);
  }
  // The salary lands first, so a terrible landing eats into fresh pay rather
  // than the pay softening a debt already taken — and both mutations still
  // funnel through applyEffects, the one seam every stat change goes through.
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
  // An interaction event reaches the whole table: `others` lands on every
  // player but the mover — including one parked on ゴール, who is still at
  // the table even when nextTurn skips them. Position and goal never move;
  // only the lander walks.
  const others = event?.others;
  let players = state.players.map((p, i) =>
    i === index ? moved : others ? { ...p, stats: applyEffects(p.stats, others) } : p,
  );

  // The stage turns over only when the *last* player reaches ゴール — early
  // finishers park there and get skipped by nextTurn until then. On the
  // final stage there is nothing to advance into: the match ends instead.
  const allGoal = players.every((p) => p.goal);
  const advancing = allGoal && state.stage < STAGES.length - 1;
  if (advancing) {
    // Entering 社会人 clears a job that cannot have been chosen — one a
    // pre-大学 client wrote early, reading this stage index as 社会人.
    // Without this, `mustChoose` sees a job already set and skips 就職 for
    // that player permanently: never asked, never drawing from a career
    // they picked.
    //
    // A player the exam turned away is the exception, and the reason this
    // reads `graduated` rather than clearing outright: they chose at 大学,
    // from the same modal, gated the same way. Their job is the year they
    // have already been working, and 就職 has nothing left to ask them.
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
    // Player 0 opens every stage; mid-stage the turn passes as before.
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
      // A square with no event has no popup to pace, so it is born closed.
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

// What the event popup shows at each step of its reveal. Pure on purpose,
// like lifeDice and lifeLayout: the scene asks what to draw and draws it, and
// the answer is worth testing without a Phaser canvas in the room.

import { BABY, TIER_STINGER, WEDDING } from '../audio/lifeSfx';
import type { ToneSpec } from '../audio/sfx';
import type { LifeEvent, Square, Tier } from '../core/life/board';
import { romanceMoment } from '../core/life/romance';
import type { RevealStep, TurnLog } from '../core/life/state';
import { STAT_KEYS, STAT_LABELS } from '../core/life/stats';

/** A delta as the popup writes it: signed, so +0 never appears unsigned. */
export function signed(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

/**
 * The popup's one line about everyone else, or null when the event touches
 * only whoever landed — which is when the line is not drawn at all.
 *
 * In STAT_KEYS order, like the stat grid above it. Total over whatever the
 * network held, exactly as `revealStep` and `turnKind` are: this is read
 * straight off `last.event`, so junk shapes answer null and junk values are
 * skipped rather than drawn.
 */
export function othersLine(event: LifeEvent | null): string | null {
  if (event === null || typeof event !== 'object') return null;

  const { others } = event as { others?: unknown };
  if (others === null || typeof others !== 'object' || Array.isArray(others)) return null;

  const deltas = others as Record<string, unknown>;
  const parts = STAT_KEYS.flatMap((key) => {
    const delta = deltas[key];
    if (typeof delta !== 'number' || !Number.isFinite(delta)) return [];
    return [`${STAT_LABELS[key]} ${signed(delta)}`];
  });
  return parts.length === 0 ? null : `みんな ${parts.join('  ')}`;
}

export interface EventButton {
  /** The word on the button, or null while the spinner has its place. */
  label: string | null;
  /**
   * Whether the waiting ring turns in the button's middle. It is live exactly
   * when this is false: a second tap while the first is still in flight would
   * write the same step twice.
   */
  spinner: boolean;
}

export interface EventPanel {
  /** Whether the six stat cells are drawn. */
  showStats: boolean;
  /** The footer button, or null when this device may not advance. */
  button: EventButton | null;
}

/**
 * Where the thrower's own tap has got to.
 *
 * Advancing is a network write, so the button has more to say than its label:
 * `waiting` is a write in flight, and `retry` is one that never landed — it
 * was rejected, refused, or simply never answered by a device with no
 * network. Both are states the player has to be able to see, because the
 * popup itself does not move until the room does.
 */
export type TapPhase = 'ready' | 'waiting' | 'retry';

/** What the button says when the last tap never reached the room. */
export const RETRY_LABEL = 'もういちど';

/**
 * The panel at `step`, for a device that either did (`isOwner`) or did not
 * throw the dice.
 *
 * Only the thrower gets a button: their taps drive the popup on every device,
 * so a button anywhere else would be a lie. Nothing takes its place — the
 * panel header already names whose event this is.
 *
 * `phase` is what the tap itself is doing, and both of its non-idle values
 * exist because the popup cannot move until the room does. While the write
 * is in flight the button turns instead of reading つぎへ, so a tap that is
 * working does not look like one that was swallowed; if that write never
 * lands the button comes back asking to be pressed again, because an
 * unchanged つぎへ over a popup that did not move reads as dead.
 */
export function eventPanel(
  step: RevealStep,
  isOwner: boolean,
  phase: TapPhase = 'ready',
): EventPanel {
  const showStats = step >= 1;
  if (!isOwner || step >= 2) return { showStats, button: null };

  if (phase === 'waiting') return { showStats, button: { label: null, spinner: true } };

  const label = step === 0 ? 'つぎへ' : 'とじる';
  return { showStats, button: { label: phase === 'retry' ? RETRY_LABEL : label, spinner: false } };
}

/** Which popups are open over the board. */
export interface OpenPanels {
  event: boolean;
  result: boolean;
  status: boolean;
  job: boolean;
  exam: boolean;
  hand: boolean;
}

/**
 * Whether リセット and ステータス stay live under what is open.
 *
 * Both sit outside every popup and no dim layer is interactive, so a tap in
 * either place otherwise reaches straight through whatever covers it — and in
 * リセット's case resets the match for all four players.
 *
 * The event, job, and exam popups are リセット's exceptions. Only the player
 * with the popup up — the thrower, the chooser, the examinee — can advance
 * it, so if they close the tab it stays up on every other device with no
 * local way out — and メニューへ does not substitute, because the room is
 * still `phase: 'playing'` and re-entering 人生ゲーム routes straight back to
 * the frozen board. The exposure is small: on a 420x912 board the panel spans
 * y 286..626 while リセット sits at y=150, so this is a small target at the
 * top of the screen staying hot while a player reads, not a tap reaching
 * through the panel. The result, status, and hand panels are all dismissible
 * locally, so none of them can strand anyone and all three keep the
 * stricter rule.
 */
export function boardButtons(open: OpenPanels): { reset: boolean; status: boolean } {
  if (open.result || open.status || open.hand) return { reset: false, status: false };

  // The job and exam modals keep リセット for the same reason the event
  // popup does: only the player at the modal can act, and if they close the
  // tab the other three need a way out.
  return { reset: true, status: !open.event && !open.job && !open.exam };
}

/**
 * Which kind of beat a turn log is: a career chosen, an exam thrown, or an
 * ordinary spin.
 *
 * Part of a turn's identity, alongside whom it moved and from where. Those
 * alone do not separate an exam from the choice it opens: a player who fails
 * 大学受験 mints an exam log and then, from the modal it opens, a choose log
 * — same player, same square, roll 0 on both, because neither beat moves a
 * token. Without this the scene reads the choice as a redelivery of the exam
 * and swallows its splash.
 *
 * The job's id is part of the answer, not just the fact of one: two careers
 * are two beats. Two snapshots of a single turn always agree here — only
 * `step` moves between them — so a genuine reveal step still compares equal,
 * and a redelivered choose log still does not replay its splash.
 *
 * Total over whatever the network held, exactly as `revealStep` is: this is
 * read straight off a snapshot, and a malformed log must answer rather than
 * throw. Anything unrecognizable reads as a spin — the kind with no splash
 * of its own to miss.
 *
 * A やすむ is a beat of its own for the same reason: it mints roll 0 on the
 * resting player's own square, which is exactly the shape a buy has, so
 * without a kind the break after a buy would read as that buy redelivered.
 *
 * A played card and a bought one are beats of their own too, each with a
 * splash the scene must not swallow as a redelivered spin. `bought` is not
 * enough by itself, though: a カードマス landing also mints it, on a log that
 * moved the token — `roll === 0` is what tells a real buy (the turn
 * player's own pre-spin window) from that landing, so the walk still
 * animates instead of reading as a buy with nothing to show for it.
 *
 * `seq` — the log's position in the match's monotonic sequence, stamped by
 * `reduce` on every NEW log — is appended when present. `left` alone cannot
 * separate two identical consecutive plays once a buy in between is missed
 * by a coalescing Firestore listener: both plays can land on the same card
 * id, target, and post-play hand size, with every other field (player,
 * from, to, roll) constant too. `seq` can't collide there, because the
 * missed buy still minted its own log and consumed a value. Appending it is
 * safe for the other case above it — two snapshots of one open turn — only
 * because `advance` never touches `seq`; only `step` moves between them, so
 * they still share it. A log with no `seq` at all (a document written
 * before this field existed) keeps exactly its old identity string, so an
 * in-flight room mid-deploy does not change meaning underfoot.
 */
export function turnKind(log: TurnLog): string {
  const base = turnKindBase(log);
  if (log === null || typeof log !== 'object') return base;

  const { seq } = log as { seq?: unknown };
  return typeof seq === 'number' && Number.isInteger(seq) ? `${base}:${seq}` : base;
}

function turnKindBase(log: TurnLog): string {
  if (log === null || typeof log !== 'object') return 'spin';

  const { job, exam } = log as { job?: unknown; exam?: unknown };
  if (typeof job === 'string') return `choose:${job}`;
  if (exam !== null && typeof exam === 'object') return 'exam';

  const { rest } = log as { rest?: unknown };
  if (rest !== null && typeof rest === 'object') return 'rest';

  const { card, bought } = log as { card?: unknown; bought?: unknown };
  if (card !== null && typeof card === 'object') {
    const c = card as { id?: unknown; target?: unknown; left?: unknown };
    return `play:${String(c.id)}:${c.target ?? ''}:${c.left ?? ''}`;
  }
  if (typeof bought === 'string' && (log as { roll?: unknown }).roll === 0) {
    return `buy:${bought}`;
  }
  return 'spin';
}

/**
 * The tier the popup (and the landing burst) should color by.
 *
 * The log's own tier when it has one — stress can downgrade a landing, so
 * what was dealt outranks what the board promised. A log written before
 * tiers were stored has no tier key at all; the square is the only witness
 * left, and before the downgrade existed it was always right.
 */
export function dealtTier(log: TurnLog, square: Square): Tier | null {
  return log.tier ?? square.tier;
}

/**
 * What the reveal sounds like: the tier's own stinger, except where the event
 * is a milestone the tier cannot say. A wedding and a birth are both dealt off
 * a great square, and three notes up a major triad is a thin thing to marry
 * to. Read off the label, which is all the log carries — the reducer strips
 * romance's own bookkeeping before writing (see core/life/state.ts).
 *
 * Empty rather than null so no caller needs a branch: `playSfx` of no tones
 * is silence.
 *
 * Total over whatever the network held, like `dealtTier` above it. `room.ts`'s
 * `isRenderable` already rejects a snapshot whose `tier` names no pool, so
 * this is a second line rather than the only one — but it is a cheap one, and
 * the failure it forecloses is not a wrong icon: an undefined cue reaching
 * `playSfx` throws inside the tween that called it, and a throw in the game
 * loop takes the whole board down, not just the sound.
 */
export function eventCue(log: TurnLog, tier: Tier | null): ToneSpec[] {
  const moment = log.event ? romanceMoment(log.event.label) : null;
  if (moment === 'wedding') return WEDDING;
  if (moment === 'baby') return BABY;
  if (tier === null) return [];
  const stinger: ToneSpec[] | undefined = TIER_STINGER[tier];
  return stinger ?? [];
}

/**
 * Whether stress soured this landing — the popup's cue to say so.
 *
 * A ハートマス is excluded rather than compared: it promises no tier, so it
 * has none to be downgraded from, and the tier on its log is the drawn
 * romance's own — carried so the popup can colour itself, not because
 * anything soured. Comparing it to the square's `null` would be true every
 * time, putting the stress note under every heart event.
 */
export function luckDowngraded(log: TurnLog, square: Square): boolean {
  if (square.heart === true) return false;
  return log.tier != null && log.tier !== square.tier;
}

/** The popup's one-line why, under a card stress made worse than its square. */
export const STRESS_NOTE = 'ストレスで運がにげた…';

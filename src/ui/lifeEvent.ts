// What the event popup shows at each step of its reveal. Pure on purpose,
// like lifeDice and lifeLayout: the scene asks what to draw and draws it, and
// the answer is worth testing without a Phaser canvas in the room.

import type { RevealStep } from '../core/life/state';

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
 * through the panel. The result and status panels are both dismissible
 * locally, so neither can strand anyone and both keep the stricter rule.
 */
export function boardButtons(open: OpenPanels): { reset: boolean; status: boolean } {
  if (open.result || open.status) return { reset: false, status: false };

  // The job and exam modals keep リセット for the same reason the event
  // popup does: only the player at the modal can act, and if they close the
  // tab the other three need a way out.
  return { reset: true, status: !open.event && !open.job && !open.exam };
}

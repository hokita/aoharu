// What the event popup shows at each step of its reveal. Pure on purpose,
// like lifeDice and lifeLayout: the scene asks what to draw and draws it, and
// the answer is worth testing without a Phaser canvas in the room.

import type { RevealStep } from '../core/life/state';

export interface EventPanel {
  /** Whether the six stat cells are drawn. */
  showStats: boolean;
  /** The footer button, or null when this device may not advance. */
  button: { label: string } | null;
}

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
 * `retry` is the state after a tap that went nowhere. Advancing is a network
 * write, so a tap can be refused, rejected, or — an offline phone's answer —
 * simply never answered at all, and the step it was aiming at never arrives.
 * The button comes back either way, and says so: an unchanged つぎへ over a
 * popup that did not move reads as a dead button, which is exactly what it
 * looked like to the player the first time.
 */
export function eventPanel(step: RevealStep, isOwner: boolean, retry = false): EventPanel {
  const showStats = step >= 1;
  if (!isOwner || step >= 2) return { showStats, button: null };

  const label = step === 0 ? 'つぎへ' : 'とじる';
  return { showStats, button: { label: retry ? RETRY_LABEL : label } };
}

/** Which popups are open over the board. */
export interface OpenPanels {
  event: boolean;
  result: boolean;
  status: boolean;
}

/**
 * Whether リセット and ステータス stay live under what is open.
 *
 * Both sit outside every popup and no dim layer is interactive, so a tap in
 * either place otherwise reaches straight through whatever covers it — and in
 * リセット's case resets the match for all four players.
 *
 * The event popup is the one exception for リセット. Only the player who
 * threw the dice can advance that popup, so if they close the tab it stays up
 * on every other device with no local way out — and メニューへ does not
 * substitute, because the room is still `phase: 'playing'` and re-entering
 * 人生ゲーム routes straight back to the frozen board. The exposure is small:
 * on a 420x912 board the panel spans y 286..626 while リセット sits at y=150,
 * so this is a small target at the top of the screen staying hot while a
 * player reads, not a tap reaching through the panel. The result and status
 * panels are both dismissible locally, so neither can strand anyone and both
 * keep the stricter rule.
 */
export function boardButtons(open: OpenPanels): { reset: boolean; status: boolean } {
  if (open.result || open.status) return { reset: false, status: false };

  return { reset: true, status: !open.event };
}

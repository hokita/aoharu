// When the table has stopped moving and it is not this device's doing.
//
// Pure on purpose, like lifeDice and lifeLayout: the scene owns the clock and
// the banner, and the rule for "we are waiting on somebody" is worth testing
// without a Phaser canvas in the room.

/**
 * How long the room may go unchanged before the board admits it is waiting.
 *
 * The board has no way to tell a player who is thinking from one whose phone
 * locked, whose tab closed, or whose connection dropped — and it never will,
 * because a device that has gone away writes nothing, which is exactly what a
 * device that is reading the card also writes. So this is not a fault
 * detector. It is the point at which staying silent stops being honest: past
 * ten seconds of a dead board, "ひろ のばん" is telling the player something
 * is fine that plainly is not.
 *
 * Ten seconds is long enough that reading an event card, or a slow phone on a
 * slow connection taking its two round trips, never trips it — the writes
 * those make reset the clock — and short enough that nobody sits in front of
 * a frozen board wondering whether the game is broken.
 */
export const STALL_MS = 10_000;

export interface TableState {
  /** Milliseconds since the room document last changed. */
  quietFor: number;
  /** A beat is still playing on this device. */
  animating: boolean;
  /** Snapshots queued behind that beat. */
  queued: number;
  /** The error latch — it already says its own piece on the banner. */
  halted: boolean;
  /**
   * The turn belongs to somebody else. False when this device holds the
   * turn: the ball is in the player's own court, and a board waiting on
   * *them* is not a stall to report.
   */
  waitingOnOther: boolean;
}

/**
 * Whether the board should say out loud that it is waiting.
 *
 * Every clause but `quietFor` is about not crying stall over a board that is
 * simply busy: a walk still animating, snapshots queued behind it, or the
 * error latch already holding the banner.
 */
export function tableStalled(table: TableState): boolean {
  if (table.halted) return false;
  if (table.animating || table.queued > 0) return false;
  if (!table.waitingOnOther) return false;

  return table.quietFor >= STALL_MS;
}

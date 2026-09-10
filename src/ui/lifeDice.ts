// The player-controlled die: what the spin button offers in each phase of a
// turn, and the pose of the die through its throw. Pure on purpose, like
// lifeLayout: the scene tweens a counter from 0 to 1 and asks for the pose,
// and that arithmetic is worth testing without a Phaser canvas in the room.

/**
 * The spin button's three phases: waiting for this device's turn, offering
 * to start the roll, and offering to throw the tumbling die.
 */
export type SpinMode = 'disabled' | 'roll' | 'throw';

export interface SpinControl {
  label: string;
  style: 'primary' | 'disabled';
  enabled: boolean;
}

export function spinControl(mode: SpinMode): SpinControl {
  switch (mode) {
    case 'disabled':
      return { label: 'サイコロを振る', style: 'disabled', enabled: false };
    case 'roll':
      return { label: 'サイコロを振る', style: 'primary', enabled: true };
    case 'throw':
      return { label: 'なげる！', style: 'primary', enabled: true };
  }
}

/**
 * The shortest tumble that reads as a tumble, in ms.
 *
 * Two things measure themselves against it, which is why it lives here with
 * the die's other arithmetic rather than in either caller. `LifeScene` gives
 * a watcher this much tumble before replaying a throw they did not start
 * (`PRE_THROW_TUMBLE`), and `canThrow` below holds なげる！ shut for the same
 * span after the die goes up — so the thrower's own die rolls at least as
 * long as every other table's copy of it, and the two can never drift.
 *
 * The guard is what this value was added for. Both phases share one button,
 * so the press that arms なげる！ leaves the finger on a control already
 * offering to throw: a tap that bounces, or a doubled one from a player used
 * to a single tap doing nothing, threw the die the first press had only just
 * picked up. The tumble was over before it was visible, and the button went
 * grey the instant they pressed サイコロを振る — which is the bug this fixes,
 * and it survived the die being moved to the middle of the board precisely
 * because it was never about where the die was drawn.
 *
 * A refused press costs one more tap against a die the player can see
 * rolling. Accepting it costs them the roll.
 */
export const TUMBLE_FLOOR_MS = 450;

/**
 * Whether a press on なげる！ is a decision to throw rather than the tail of
 * the tap that armed it. `armedAt` and `now` are both scene-clock times.
 */
export function canThrow(armedAt: number, now: number): boolean {
  return now - armedAt >= TUMBLE_FLOOR_MS;
}

export interface ThrowPose {
  /** Height above the rest point, as a fraction of the main toss's peak. */
  lift: number;
  /** Rotation still to unwind, in radians; 0 means settled face up. */
  angle: number;
  /** Growth toward the camera at the top of the toss; 1 at rest. */
  scale: number;
}

/** How much of the flight the main toss takes; the rest is the bounce. */
const TOSS_END = 0.7;
/** The bounce's height relative to the toss. */
const BOUNCE = 0.18;
/** Total rotation over the flight: a turn and a half. */
const SPIN = 3 * Math.PI;
/** How much the die grows at the top of the toss. */
const GROW = 0.35;

/**
 * Where the die is at time `t` of its throw, 0 = leaving the hand and
 * 1 = at rest. A toss up and down, then one small bounce, spinning all the
 * while and unwinding to land flat.
 */
export function throwPose(t: number): ThrowPose {
  const at = Math.min(1, Math.max(0, t));
  const arc =
    at < TOSS_END
      ? Math.sin((Math.PI * at) / TOSS_END)
      : Math.sin((Math.PI * (at - TOSS_END)) / (1 - TOSS_END)) * BOUNCE;

  return {
    lift: arc,
    // (1 - t)² decelerates the spin, so the last face is readable in flight.
    angle: SPIN * (1 - at) ** 2,
    // Growth follows the toss only; the bounce stays at true size.
    scale: 1 + (at < TOSS_END ? arc * GROW : 0),
  };
}

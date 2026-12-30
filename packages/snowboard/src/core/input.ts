export type Intent = { edge: number; crouch: boolean; jump: number | null; skid: boolean };

export type InputFrame = {
  keys: ReadonlySet<string>;
  stick: number | null;
  jumpHeld: boolean;
  brakeHeld: boolean;
};

export type InputState = { keyEdge: number; crouchSeconds: number };

export const EDGE_RAMP_SECONDS = 0.25;
const MIN_CROUCH_SECONDS = 0.15;
const FULL_CROUCH_SECONDS = 0.6;

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const SKID = ['ArrowDown', 'KeyS'];
const CROUCH = ['Space'];

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const anyHeld = (keys: ReadonlySet<string>, codes: string[]) => codes.some((c) => keys.has(c));

export function restingInput(): InputState {
  return { keyEdge: 0, crouchSeconds: 0 };
}

function keyTarget(keys: ReadonlySet<string>): number {
  return (anyHeld(keys, RIGHT) ? 1 : 0) - (anyHeld(keys, LEFT) ? 1 : 0);
}

function rampToward(value: number, target: number, dt: number): number {
  const reach = dt / EDGE_RAMP_SECONDS;
  return value + clamp(target - value, -reach, reach);
}

function jumpCharge(crouchSeconds: number): number | null {
  if (crouchSeconds < MIN_CROUCH_SECONDS) return null;
  return clamp(crouchSeconds / FULL_CROUCH_SECONDS, 0, 1);
}

export function readInput(
  state: InputState,
  frame: InputFrame,
  dt: number,
): { state: InputState; intent: Intent } {
  const keyEdge = rampToward(state.keyEdge, keyTarget(frame.keys), dt);
  const crouch = frame.jumpHeld || anyHeld(frame.keys, CROUCH);
  const crouchSeconds = crouch ? state.crouchSeconds + dt : 0;
  return {
    state: { keyEdge, crouchSeconds },
    intent: {
      edge: frame.stick === null ? keyEdge : clamp(frame.stick, -1, 1),
      crouch,
      jump: crouch ? null : jumpCharge(state.crouchSeconds),
      skid: frame.brakeHeld || anyHeld(frame.keys, SKID),
    },
  };
}

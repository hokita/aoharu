import type { FlipInput } from './flip.ts';
import type { GrabInput, ScreenSide } from './grab.ts';
import type { PressInput } from './press.ts';

export type Intent = {
  edge: number;
  crouch: boolean;
  jump: number | null;
  skid: boolean;
  grab: GrabInput;
  flip: FlipInput;
  press: PressInput;
};

export type InputFrame = {
  keys: ReadonlySet<string>;
  stick: number | null;
  lift: number | null;
  jumpHeld: boolean;
  brakeHeld: boolean;
};

export type InputState = { keyEdge: number; crouchSeconds: number; heldOver: boolean };

export const EDGE_RAMP_SECONDS = 0.25;
export const STICK_DEAD_ZONE = 0.1;
const STICK_CURVE = 1.6;
const LIFT_THRESHOLD = 0.5;
const FULL_CROUCH_SECONDS = 0.6;

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const SKID = ['ArrowDown', 'KeyS'];
const CROUCH = ['Space'];
const UP = ['ArrowUp', 'KeyW'];
const TAIL_PRESS = ['ShiftLeft', 'ShiftRight'];

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const anyHeld = (keys: ReadonlySet<string>, codes: string[]) => codes.some((c) => keys.has(c));

export function restingInput(): InputState {
  return { keyEdge: 0, crouchSeconds: 0, heldOver: false };
}

export function swallowCrouch(state: InputState): InputState {
  return { ...state, crouchSeconds: 0, heldOver: true };
}

function keyTarget(keys: ReadonlySet<string>): number {
  return (anyHeld(keys, RIGHT) ? 1 : 0) - (anyHeld(keys, LEFT) ? 1 : 0);
}

function rampToward(value: number, target: number, dt: number): number {
  const reach = dt / EDGE_RAMP_SECONDS;
  return value + clamp(target - value, -reach, reach);
}

export function stickEdge(stick: number): number {
  const past = (Math.min(1, Math.abs(stick)) - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE);
  return past <= 0 ? 0 : Math.sign(stick) * past ** STICK_CURVE;
}

const GRAB_SIDE_STICK = 0.5;

function grabButton(frame: InputFrame): boolean {
  return frame.brakeHeld || anyHeld(frame.keys, TAIL_PRESS);
}

function sideOf(frame: InputFrame): ScreenSide | null {
  const stick = frame.stick ?? 0;
  if (anyHeld(frame.keys, LEFT) || stick < -GRAB_SIDE_STICK) return 'left';
  if (anyHeld(frame.keys, RIGHT) || stick > GRAB_SIDE_STICK) return 'right';
  return null;
}

function grabInput(frame: InputFrame): GrabInput {
  const lift = frame.lift ?? 0;
  return {
    jump: frame.jumpHeld || anyHeld(frame.keys, CROUCH),
    grab: grabButton(frame),
    up: anyHeld(frame.keys, UP) || lift > LIFT_THRESHOLD,
    down: anyHeld(frame.keys, SKID) || lift < -LIFT_THRESHOLD,
    side: sideOf(frame),
  };
}

const FLIP_LIFT = 0.35;

function flipInput(frame: InputFrame): FlipInput {
  const lift = frame.lift ?? 0;
  return {
    front: anyHeld(frame.keys, UP) || lift > FLIP_LIFT,
    back: anyHeld(frame.keys, SKID) || lift < -FLIP_LIFT,
    grabbing: grabButton(frame),
  };
}

const PRESS_START_LIFT = 0.6;

function deliberateLift(frame: InputFrame): boolean {
  const lift = Math.abs(frame.lift ?? 0);
  return lift > PRESS_START_LIFT && lift > Math.abs(frame.stick ?? 0);
}

function pressInput(frame: InputFrame): PressInput {
  const lift = frame.lift ?? 0;
  const keyed = anyHeld(frame.keys, UP) || anyHeld(frame.keys, TAIL_PRESS);
  return {
    nose: anyHeld(frame.keys, UP) || lift > LIFT_THRESHOLD,
    tail: anyHeld(frame.keys, TAIL_PRESS) || lift < -LIFT_THRESHOLD,
    deliberate: keyed || deliberateLift(frame),
  };
}

export function chargeOf(state: InputState): number {
  return clamp(state.crouchSeconds / FULL_CROUCH_SECONDS, 0, 1);
}

export function readInput(
  state: InputState,
  frame: InputFrame,
  dt: number,
): { state: InputState; intent: Intent } {
  const keyEdge = rampToward(state.keyEdge, keyTarget(frame.keys), dt);
  const pressing = frame.jumpHeld || anyHeld(frame.keys, CROUCH);
  const heldOver = state.heldOver && pressing;
  const crouch = pressing && !heldOver;
  const crouchSeconds = crouch ? state.crouchSeconds + dt : 0;
  return {
    state: { keyEdge, crouchSeconds, heldOver },
    intent: {
      edge: frame.stick === null ? keyEdge : stickEdge(frame.stick),
      crouch,
      jump: crouch || state.crouchSeconds === 0 ? null : chargeOf(state),
      skid: frame.brakeHeld || anyHeld(frame.keys, SKID),
      grab: grabInput(frame),
      flip: flipInput(frame),
      press: pressInput(frame),
    },
  };
}

export type Ring = { left: number; top: number; width: number };

export function joystickReading(ring: Ring, x: number, y: number): { stick: number; lift: number } {
  const radius = ring.width / 2;
  return {
    stick: clamp((x - (ring.left + radius)) / radius, -1, 1),
    lift: clamp((ring.top + radius - y) / radius, -1, 1),
  };
}

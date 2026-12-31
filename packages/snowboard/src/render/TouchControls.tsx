import { type PointerEvent, type ReactNode, type RefObject, useRef } from 'react';

import { brakeLabel } from '../core/hud.ts';
import { joystickReading } from '../core/input.ts';
import type { Phase } from '../core/run.ts';
import { Icon } from './icons.tsx';
import type { InputSource } from './useInputFrame.ts';

const KNOB_TRAVEL = 0.5;

const hold = (element: HTMLElement, held: boolean) => {
  element.toggleAttribute('data-held', held);
};

function Joystick({ input }: { input: InputSource }) {
  const knob = useRef<HTMLSpanElement>(null);

  const steer = (event: PointerEvent<HTMLDivElement>) => {
    const ring = event.currentTarget.getBoundingClientRect();
    const travel = (ring.width / 2) * KNOB_TRAVEL;
    const { stick, lift } = joystickReading(ring, event.clientX, event.clientY);
    input.touch.stick = stick;
    input.touch.lift = lift;
    if (knob.current) knob.current.style.translate = `${stick * travel}px ${-lift * travel}px`;
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    hold(event.currentTarget, false);
    input.touch.stick = null;
    input.touch.lift = null;
    if (knob.current) knob.current.style.translate = '';
  };

  return (
    <div
      className="joystick"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        hold(event.currentTarget, true);
        input.pressStart();
        steer(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) steer(event);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <Icon name="left" className="chevron left" />
      <Icon name="right" className="chevron right" />
      <span ref={knob} />
    </div>
  );
}

function HoldButton({
  className,
  label,
  onHold,
  buttonRef,
  children,
}: {
  className: string;
  label: string;
  onHold: (held: boolean) => void;
  buttonRef?: RefObject<HTMLButtonElement | null>;
  children?: ReactNode;
}) {
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    hold(event.currentTarget, false);
    onHold(false);
  };
  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={-1}
      className={className}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        hold(event.currentTarget, true);
        onHold(true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
      {label}
    </button>
  );
}

function ChargeRing() {
  return (
    <svg className="charge" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="46" pathLength="100" />
    </svg>
  );
}

export function TouchControls({
  input,
  charge,
  phase,
}: {
  input: InputSource;
  charge: RefObject<HTMLButtonElement | null>;
  phase: Phase;
}) {
  return (
    <div className="touch" aria-hidden="true">
      <Joystick input={input} />
      <HoldButton
        className="brake"
        label={brakeLabel(phase)}
        onHold={(held) => {
          input.touch.brakeHeld = held;
        }}
      />
      <HoldButton
        className="jump"
        label="JUMP"
        buttonRef={charge}
        onHold={(held) => {
          if (held) input.pressStart();
          input.touch.jumpHeld = held;
        }}
      >
        <ChargeRing />
      </HoldButton>
    </div>
  );
}

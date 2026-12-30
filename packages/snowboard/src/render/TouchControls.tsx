import { type PointerEvent, type ReactNode, type RefObject, useRef } from 'react';

import type { InputSource } from './useInputFrame.ts';

const KNOB_TRAVEL = 0.5;

const hold = (element: HTMLElement, held: boolean) => {
  element.toggleAttribute('data-held', held);
};

function Chevron({ side }: { side: 'left' | 'right' }) {
  return (
    <svg className={`chevron ${side}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={side === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  );
}

function Joystick({ input }: { input: InputSource }) {
  const knob = useRef<HTMLSpanElement>(null);

  const steer = (event: PointerEvent<HTMLDivElement>) => {
    const ring = event.currentTarget.getBoundingClientRect();
    const radius = ring.width / 2;
    const offset = (event.clientX - (ring.left + radius)) / radius;
    const stick = Math.max(-1, Math.min(1, offset));
    input.touch.stick = stick;
    if (knob.current) knob.current.style.translate = `${stick * KNOB_TRAVEL * radius}px 0`;
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    hold(event.currentTarget, false);
    input.touch.stick = null;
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
      <Chevron side="left" />
      <Chevron side="right" />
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
}: {
  input: InputSource;
  charge: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div className="touch" aria-hidden="true">
      <Joystick input={input} />
      <HoldButton
        className="brake"
        label="BRAKE"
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

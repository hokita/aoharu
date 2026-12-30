import { type PointerEvent, useRef } from 'react';

import type { InputSource } from './useInputFrame.ts';

const KNOB_TRAVEL = 0.5;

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
  const release = () => {
    input.touch.stick = null;
    if (knob.current) knob.current.style.translate = '';
  };

  return (
    <div
      className="joystick"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        input.pressStart();
        steer(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) steer(event);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span ref={knob} />
    </div>
  );
}

function HoldButton({
  className,
  label,
  onHold,
}: {
  className: string;
  label: string;
  onHold: (held: boolean) => void;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      className={className}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onHold(true);
      }}
      onPointerUp={() => onHold(false)}
      onPointerCancel={() => onHold(false)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {label}
    </button>
  );
}

export function TouchControls({ input }: { input: InputSource }) {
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
        onHold={(held) => {
          if (held) input.pressStart();
          input.touch.jumpHeld = held;
        }}
      />
    </div>
  );
}

import type { RefObject } from 'react';

import { Icon } from './icons.tsx';

type Props = {
  speed: RefObject<HTMLSpanElement | null>;
  score: RefObject<HTMLParagraphElement | null>;
  trick: RefObject<HTMLParagraphElement | null>;
  onPause: (() => void) | null;
};

export function Hud({ speed, score, trick, onPause }: Props) {
  return (
    <div className="hud">
      <p className="speed">
        <span ref={speed}>0</span> km/h
      </p>
      <div className="hud-right">
        <p className="score" ref={score}>
          0
        </p>
        {onPause && (
          <button type="button" className="pause" aria-label="一時停止" onClick={onPause}>
            <Icon name="pause" />
          </button>
        )}
      </div>
      <p className="trick" ref={trick} role="status" />
    </div>
  );
}

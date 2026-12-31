import { type RefObject, useEffect } from 'react';

import { SHORT_TITLE, TITLE } from '../core/title.ts';
import { Icon } from './icons.tsx';
import { fitTrick } from './trickFit.ts';

type MusicToggle = { silent: boolean; onToggle: () => void };

type Props = {
  speed: RefObject<HTMLSpanElement | null>;
  score: RefObject<HTMLParagraphElement | null>;
  trick: RefObject<HTMLParagraphElement | null>;
  balance: RefObject<HTMLDivElement | null>;
  grinding: boolean;
  ready: boolean;
  onPause: (() => void) | null;
  music: MusicToggle | null;
};

export function Hud({ speed, score, trick, balance, grinding, ready, onPause, music }: Props) {
  useEffect(() => {
    const refit = () => fitTrick(trick.current);
    window.addEventListener('resize', refit);
    return () => window.removeEventListener('resize', refit);
  }, [trick]);

  return (
    <div className="hud">
      {ready ? (
        <h1 className="title">
          <span className="full">{TITLE}</span>
          <span className="short">{SHORT_TITLE}</span>
        </h1>
      ) : (
        <p className="speed">
          <span ref={speed}>0</span> km/h
        </p>
      )}
      <div className="hud-right">
        <p className="score" ref={score}>
          0
        </p>
        {music && (
          <button
            type="button"
            className="music"
            aria-label={music.silent ? '音楽をつける' : '音楽を消す'}
            onClick={music.onToggle}
          >
            <Icon name={music.silent ? 'muted' : 'sound'} />
          </button>
        )}
        {onPause && (
          <button type="button" className="pause" aria-label="一時停止" onClick={onPause}>
            <Icon name="pause" />
          </button>
        )}
      </div>
      <p className="trick" ref={trick} role="status" />
      {grinding && (
        <div className="balance" ref={balance} aria-hidden="true">
          <span />
        </div>
      )}
    </div>
  );
}

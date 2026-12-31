import { useEffect, useRef, useState } from 'react';

import { VOLUME_STEPS } from '../audio/settings.ts';
import { quitStep } from '../core/quit.ts';

type Volume = { step: number; onStep: (step: number) => void };
type Props = {
  onResume: () => void;
  onRestart: () => void;
  onQuit: (href: string) => void;
  points: () => number;
  volume: Volume | null;
};

export function PauseMenu({ onResume, onRestart, onQuit, points, volume }: Props) {
  const [asking, setAsking] = useState(false);
  const resume = useRef<HTMLButtonElement>(null);
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => (asking ? stay : resume).current?.focus(), [asking]);

  const quit = (confirmed: boolean) => {
    const step = quitStep(points(), confirmed, {
      referrer: document.referrer,
      origin: window.location.origin,
    });
    if (step === 'confirm') setAsking(true);
    else onQuit(step.leaveTo);
  };

  if (asking)
    return (
      <div className="menu" role="alertdialog" aria-modal="true" aria-labelledby="menu-title">
        <div className="menu-panel">
          <h2 id="menu-title">スコアは保存されません</h2>
          <button type="button" ref={stay} onClick={() => setAsking(false)}>
            つづける
          </button>
          <button type="button" className="secondary" onClick={() => quit(true)}>
            やめてホームへ
          </button>
        </div>
      </div>
    );

  return (
    <div className="menu" role="dialog" aria-modal="true" aria-labelledby="menu-title">
      <div className="menu-panel">
        <h2 id="menu-title">一時停止中</h2>
        <button type="button" ref={resume} onClick={onResume}>
          再開
        </button>
        <button type="button" className="secondary" onClick={onRestart}>
          やり直す
        </button>
        <button type="button" className="secondary" onClick={() => quit(false)}>
          やめる
        </button>
        {volume && (
          <label className="volume">
            音楽の音量
            <input
              type="range"
              min={0}
              max={VOLUME_STEPS}
              step={1}
              value={volume.step}
              onChange={(event) => volume.onStep(Number(event.currentTarget.value))}
            />
          </label>
        )}
      </div>
    </div>
  );
}

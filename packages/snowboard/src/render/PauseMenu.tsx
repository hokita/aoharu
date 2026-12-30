import { useEffect, useRef } from 'react';

import { VOLUME_STEPS } from '../audio/settings.ts';

type Volume = { step: number; onStep: (step: number) => void };
type Props = { onResume: () => void; onRestart: () => void; volume: Volume | null };

export function PauseMenu({ onResume, onRestart, volume }: Props) {
  const resume = useRef<HTMLButtonElement>(null);
  useEffect(() => resume.current?.focus(), []);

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

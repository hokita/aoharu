import { useEffect, useRef } from 'react';

type Props = { onResume: () => void; onRestart: () => void };

export function PauseMenu({ onResume, onRestart }: Props) {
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
      </div>
    </div>
  );
}

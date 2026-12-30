import { useProgress } from '@react-three/drei';

import type { Tier } from '../core/quality.ts';
import { type FrameSample, statsLines } from '../core/stepClock.ts';

export function Loading() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="status" role="status">
      <p>キャラクターを読み込み中… {Math.round(progress)}%</p>
    </div>
  );
}

export function Stats({
  sample,
  tier,
  corner = 'left',
}: {
  sample: FrameSample | null;
  tier: Tier;
  corner?: 'left' | 'right';
}) {
  if (!sample) return null;
  return (
    <p className={`stats ${corner}`}>
      {statsLines(sample, tier).map((line) => (
        <span key={line}>{line}</span>
      ))}
    </p>
  );
}

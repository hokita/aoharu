import { useProgress } from '@react-three/drei';

import type { Tier } from '../core/quality.ts';
import type { FrameSample } from './FrameStats.tsx';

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
  const triangles = (sample.triangles / 1000).toFixed(1);
  return (
    <p className={`stats ${corner}`}>
      {sample.fps} fps · {sample.calls} draws · {triangles}k tris · {tier}
    </p>
  );
}

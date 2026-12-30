import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';

import { replayFrames, replayTime } from '../core/replay.ts';

type Props = { seconds: number; ready: boolean; onDone: () => void };

export function ReplayDriver({ seconds, ready, onDone }: Props) {
  const advance = useThree((state) => state.advance);

  useEffect(() => {
    if (!ready) return;
    const frames = replayFrames(seconds);
    let frame = 0;
    let request = 0;
    const next = () => {
      frame += 1;
      advance(replayTime(frame));
      if (frame < frames) request = requestAnimationFrame(next);
      else onDone();
    };
    request = requestAnimationFrame(next);
    return () => cancelAnimationFrame(request);
  }, [advance, seconds, ready, onDone]);

  return null;
}

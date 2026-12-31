import type { GrabKind } from '../core/grab.ts';
import type { Phase } from '../core/run.ts';

export type TrickView = {
  phase: Phase;
  grab: GrabKind | null;
  grinding: boolean;
  speed: number;
};

export type Cue = 'thump' | 'scuff' | 'whoosh';

export const SCRAPE = { minRate: 0.7, maxRate: 1.5, fullSpeed: 18 };

export function cuesBetween(previous: TrickView, next: TrickView): Cue[] {
  const cues: Cue[] = [];
  if (previous.phase === 'air' && next.phase === 'landed') cues.push('thump');
  if (previous.phase === 'air' && next.phase === 'wobble') cues.push('scuff');
  if (previous.grab === null && next.grab !== null) cues.push('whoosh');
  return cues;
}

export function scrapeRate({ grinding, speed }: TrickView): number | null {
  if (!grinding) return null;
  const share = Math.min(1, Math.max(0, speed / SCRAPE.fullSpeed));
  return SCRAPE.minRate + (SCRAPE.maxRate - SCRAPE.minRate) * share;
}

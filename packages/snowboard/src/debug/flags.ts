import { CLIPS, type ClipName } from '../core/clips.ts';
import { TIER_NAMES, type Tier } from '../core/quality.ts';

export type DebugView = 'viewer';

function hasDebug(search: string, flag: string): boolean {
  return new URLSearchParams(search).getAll('debug').includes(flag);
}

export function debugView(search: string): DebugView | null {
  return hasDebug(search, 'viewer') ? 'viewer' : null;
}

export function showsStats(search: string): boolean {
  return hasDebug(search, 'stats');
}

export function forcedTier(search: string): Tier | null {
  const named = new URLSearchParams(search).get('tier');
  return TIER_NAMES.find((tier) => tier === named) ?? null;
}

export function clipForKey(key: string): ClipName | null {
  const index = Number(key) - 1;
  return Number.isInteger(index) ? (CLIPS[index] ?? null) : null;
}

const PLAN_FRAME_SECONDS = 6.6;

export function replaySeconds(search: string): number | null {
  if (!hasDebug(search, 'replay')) return null;
  const seconds = Number(new URLSearchParams(search).get('t'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : PLAN_FRAME_SECONDS;
}

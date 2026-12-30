import { CLIPS, type ClipName } from '../core/clips.ts';

export type DebugView = 'viewer';

export function debugView(search: string): DebugView | null {
  return new URLSearchParams(search).get('debug') === 'viewer' ? 'viewer' : null;
}

export function clipForKey(key: string): ClipName | null {
  const index = Number(key) - 1;
  return Number.isInteger(index) ? (CLIPS[index] ?? null) : null;
}

const PLAN_FRAME_SECONDS = 6.6;

export function replaySeconds(search: string): number | null {
  const params = new URLSearchParams(search);
  if (params.get('debug') !== 'replay') return null;
  const seconds = Number(params.get('t'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds : PLAN_FRAME_SECONDS;
}

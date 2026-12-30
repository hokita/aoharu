import { CLIPS, type ClipName } from '../core/clips.ts';

export type DebugView = 'viewer';

export function debugView(search: string): DebugView | null {
  return new URLSearchParams(search).get('debug') === 'viewer' ? 'viewer' : null;
}

export type RiderSource = 'meshy' | 'scripted';

export function riderSource(search: string): RiderSource {
  return new URLSearchParams(search).get('rider') === 'scripted' ? 'scripted' : 'meshy';
}

export function clipForKey(key: string): ClipName | null {
  const index = Number(key) - 1;
  return Number.isInteger(index) ? (CLIPS[index] ?? null) : null;
}

import { CLIPS, type ClipName } from '../core/clips.ts';

export type DebugView = 'viewer';

export function debugView(search: string): DebugView | null {
  return new URLSearchParams(search).get('debug') === 'viewer' ? 'viewer' : null;
}

export function clipForKey(key: string): ClipName | null {
  const index = Number(key) - 1;
  return Number.isInteger(index) ? (CLIPS[index] ?? null) : null;
}

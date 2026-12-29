export type DebugView = 'viewer';

export function debugView(search: string): DebugView | null {
  return new URLSearchParams(search).get('debug') === 'viewer' ? 'viewer' : null;
}

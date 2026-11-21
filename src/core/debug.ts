export function isDebug(search: string): boolean {
  return new URLSearchParams(search).get('debug') === 'true';
}

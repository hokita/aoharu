const KEY = 'aoharu:lastGame';

export function loadLastPlayed(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveLastPlayed(gameKey: string): void {
  try {
    localStorage.setItem(KEY, gameKey);
  } catch {}
}

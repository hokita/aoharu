const keyFor = (gameKey: string) => `aoharu:best:${gameKey}`;

export function loadBest(gameKey: string): number {
  try {
    const raw = localStorage.getItem(keyFor(gameKey));
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function saveBest(gameKey: string, score: number): number {
  const best = Math.max(loadBest(gameKey), score);
  try {
    localStorage.setItem(keyFor(gameKey), String(best));
  } catch {}
  return best;
}

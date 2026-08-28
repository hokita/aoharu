// The persistence seam: the future DB-backed shared leaderboard replaces
// only this file. localStorage may be missing or throwing (Safari private
// mode throws on write), so every touch is guarded.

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

/** Persists `score` if it beats the stored best; returns the resulting best. */
export function saveBest(gameKey: string, score: number): number {
  const best = Math.max(loadBest(gameKey), score);
  try {
    localStorage.setItem(keyFor(gameKey), String(best));
  } catch {
    // Storage unavailable: the returned best is still right for this session.
  }
  return best;
}

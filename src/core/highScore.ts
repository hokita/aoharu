const keyFor = (gameKey: string) => `aoharu:best:${gameKey}`;

function parseScore(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

export function loadBest(gameKey: string): number | null {
  try {
    return parseScore(localStorage.getItem(keyFor(gameKey)));
  } catch {
    return null;
  }
}

export function saveBest(gameKey: string, score: number): number {
  const stored = loadBest(gameKey);
  const best = stored === null ? score : Math.max(stored, score);
  try {
    localStorage.setItem(keyFor(gameKey), String(best));
  } catch {}
  return best;
}

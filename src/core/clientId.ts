const KEY = 'aoharu:clientId';

let cached: string | null = null;

export function getClientId(): string {
  if (cached !== null) return cached;

  try {
    const stored = localStorage.getItem(KEY);
    if (stored) {
      cached = stored;
      return stored;
    }
  } catch {}

  const minted = crypto.randomUUID();
  try {
    localStorage.setItem(KEY, minted);
  } catch {}
  cached = minted;
  return minted;
}

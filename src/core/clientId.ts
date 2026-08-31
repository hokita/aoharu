// A stable identity for this browser, so a reload rejoins the seat it held.
//
// Storage is guarded the way core/highScore.ts guards its own: Safari private
// mode throws on write. Without storage the id still works for this session
// and is lost on reload, which costs the player their seat and nothing more.

const KEY = 'aoharu:clientId';

/** Minted once per session, so a throwing localStorage still returns stably. */
let cached: string | null = null;

export function getClientId(): string {
  if (cached !== null) return cached;

  try {
    const stored = localStorage.getItem(KEY);
    if (stored) {
      cached = stored;
      return stored;
    }
  } catch {
    // Storage unreadable: fall through and mint a session-only id.
  }

  const minted = crypto.randomUUID();
  try {
    localStorage.setItem(KEY, minted);
  } catch {
    // Session-only id: right for this session, gone on reload.
  }
  cached = minted;
  return minted;
}

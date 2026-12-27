const LEGACY_CLIENT_ID_KEY = 'aoharu:clientId';

export function legacyClientId(): string | null {
  try {
    return localStorage.getItem(LEGACY_CLIENT_ID_KEY);
  } catch {
    return null;
  }
}

// The name this browser last played under, so a returning player takes a seat
// with one tap instead of retyping.
//
// Storage is guarded the way core/clientId.ts guards its own: Safari private
// mode throws on write, and losing this costs a retype and nothing more.

const KEY = 'aoharu:life:name';

/** The remembered name, or '' when there is none. */
export function loadPlayerName(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    // Storage unreadable: the field starts empty, which is only a retype.
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // Unwritable storage: the player retypes next time.
  }
}

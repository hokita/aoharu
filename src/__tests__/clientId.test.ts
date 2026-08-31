import { afterEach, describe, expect, it, vi } from 'vitest';

/** A minimal in-memory localStorage — vitest runs in node, which has none. */
function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

/** The module caches its id, so every reload in a test needs a fresh copy. */
async function loadModule(): Promise<() => string> {
  vi.resetModules();
  return (await import('../core/clientId')).getClientId;
}

describe('getClientId', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the same id every time in one session', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const getClientId = await loadModule();

    expect(getClientId()).toBe(getClientId());
  });

  // The whole point of persisting it: a reload rejoins the seat it held.
  it('keeps the same id across a reload', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const first = (await loadModule())();
    const second = (await loadModule())();

    expect(second).toBe(first);
  });

  it('gives two browsers different ids', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const first = (await loadModule())();
    vi.stubGlobal('localStorage', memoryStorage());
    const second = (await loadModule())();

    expect(second).not.toBe(first);
  });

  // Safari private mode throws on write, the same case core/highScore.ts
  // guards. An id that only lasts the session still lets you play.
  it('still returns an id when storage throws', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    const getClientId = await loadModule();

    expect(getClientId().length).toBeGreaterThan(0);
    expect(getClientId()).toBe(getClientId());
  });
});

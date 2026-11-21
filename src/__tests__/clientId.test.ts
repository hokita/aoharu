import { afterEach, describe, expect, it, vi } from 'vitest';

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

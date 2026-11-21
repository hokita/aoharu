import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadPlayerName, savePlayerName } from '../core/playerName';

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

describe('playerName', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('offers back the name that was saved', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    savePlayerName('ひろ');

    expect(loadPlayerName()).toBe('ひろ');
  });

  it('is empty before anything is saved', () => {
    vi.stubGlobal('localStorage', memoryStorage());

    expect(loadPlayerName()).toBe('');
  });

  it('survives storage that throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });

    expect(() => savePlayerName('ひろ')).not.toThrow();
    expect(loadPlayerName()).toBe('');
  });
});

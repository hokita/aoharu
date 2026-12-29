import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadLastPlayed, saveLastPlayed } from '../core/lastGame';

function storage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('last played game', () => {
  it('is nothing before any game was played', () => {
    vi.stubGlobal('localStorage', storage());

    expect(loadLastPlayed()).toBeNull();
  });

  it('remembers the game under aoharu:lastGame', () => {
    const store = storage();
    vi.stubGlobal('localStorage', store);

    saveLastPlayed('snow');

    expect(store.getItem('aoharu:lastGame')).toBe('snow');
    expect(loadLastPlayed()).toBe('snow');
  });

  it('reads as nothing and saves quietly when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });

    expect(loadLastPlayed()).toBeNull();
    expect(() => saveLastPlayed('bird')).not.toThrow();
  });
});

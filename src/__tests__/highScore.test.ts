import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadBest, saveBest } from '../core/highScore';

function stubStorage(store: Record<string, string>) {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
  });
}

function stubThrowingStorage() {
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('denied');
    },
    setItem: () => {
      throw new Error('denied'); // Safari private mode throws on write
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('highScore', () => {
  it('returns 0 when nothing is stored', () => {
    stubStorage({});
    expect(loadBest('Bird')).toBe(0);
  });

  it('round-trips a best score under the aoharu key', () => {
    const store: Record<string, string> = {};
    stubStorage(store);
    expect(saveBest('Bird', 7)).toBe(7);
    expect(store['aoharu:best:Bird']).toBe('7');
    expect(loadBest('Bird')).toBe(7);
  });

  it('keeps the higher score', () => {
    stubStorage({ 'aoharu:best:Bird': '10' });
    expect(saveBest('Bird', 4)).toBe(10);
    expect(loadBest('Bird')).toBe(10);
  });

  it('returns 0 for garbage stored values', () => {
    stubStorage({ 'aoharu:best:Bird': 'not-a-number' });
    expect(loadBest('Bird')).toBe(0);
  });

  it('never throws when storage is unavailable', () => {
    stubThrowingStorage();
    expect(loadBest('Bird')).toBe(0);
    expect(saveBest('Bird', 5)).toBe(5); // best-effort: reports the run's score
  });
});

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
      throw new Error('denied');
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('highScore', () => {
  it('has no best when nothing is stored', () => {
    stubStorage({});
    expect(loadBest('Bird')).toBeNull();
  });

  it('keeps a negative first score as the best instead of an unplayed 0', () => {
    const store: Record<string, string> = {};
    stubStorage(store);
    expect(saveBest('LifeScene', -2690)).toBe(-2690);
    expect(loadBest('LifeScene')).toBe(-2690);
  });

  it('replaces a negative best with a higher negative score', () => {
    stubStorage({ 'aoharu:best:LifeScene': '-2690' });
    expect(saveBest('LifeScene', -40)).toBe(-40);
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

  it('has no best for garbage stored values', () => {
    stubStorage({ 'aoharu:best:Bird': 'not-a-number' });
    expect(loadBest('Bird')).toBeNull();
    expect(saveBest('Bird', 3)).toBe(3);
  });

  it('never throws when storage is unavailable', () => {
    stubThrowingStorage();
    expect(loadBest('Bird')).toBeNull();
    expect(saveBest('Bird', 5)).toBe(5);
  });
});

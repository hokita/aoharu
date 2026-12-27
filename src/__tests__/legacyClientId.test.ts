import { afterEach, describe, expect, it, vi } from 'vitest';

import { legacyClientId } from '../core/legacyClientId';

function storageWith(entries: Record<string, string>) {
  const setItem = vi.fn();
  vi.stubGlobal('localStorage', { getItem: (key: string) => entries[key] ?? null, setItem });
  return setItem;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('legacyClientId', () => {
  it('returns the id the old client stored', () => {
    storageWith({ 'aoharu:clientId': '3f2b8c1e-9a4d-4e7f-8b6a-1c2d3e4f5a6b' });

    expect(legacyClientId()).toBe('3f2b8c1e-9a4d-4e7f-8b6a-1c2d3e4f5a6b');
  });

  it('returns null without minting one when nothing is stored', () => {
    const setItem = storageWith({});

    expect(legacyClientId()).toBeNull();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('returns null when storage is unavailable', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });

    expect(legacyClientId()).toBeNull();
  });
});

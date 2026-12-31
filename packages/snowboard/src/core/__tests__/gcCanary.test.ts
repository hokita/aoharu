import { afterEach, describe, expect, it, vi } from 'vitest';

import { watchCollections } from '../gcCanary.ts';

class FakeRegistry {
  static latest: FakeRegistry | null = null;
  armed = 0;
  private collected: (held: null) => void;

  constructor(collected: (held: null) => void) {
    this.collected = collected;
    FakeRegistry.latest = this;
  }

  register(): void {
    this.armed += 1;
  }

  collect(): void {
    this.collected(null);
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeRegistry.latest = null;
});

describe('watchCollections', () => {
  it('reports each collection of its canary and arms a fresh one', () => {
    vi.stubGlobal('FinalizationRegistry', FakeRegistry);
    const collected = vi.fn();
    watchCollections(collected);
    FakeRegistry.latest?.collect();
    FakeRegistry.latest?.collect();
    expect(collected).toHaveBeenCalledTimes(2);
    expect(FakeRegistry.latest?.armed).toBe(3);
  });

  it('goes quiet once stopped', () => {
    vi.stubGlobal('FinalizationRegistry', FakeRegistry);
    const collected = vi.fn();
    const stop = watchCollections(collected);
    stop();
    FakeRegistry.latest?.collect();
    expect(collected).not.toHaveBeenCalled();
    expect(FakeRegistry.latest?.armed).toBe(1);
  });
});

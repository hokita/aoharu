import { afterEach, describe, expect, it, vi } from 'vitest';

import { watchCollections } from '../gcCanary.ts';

class FakeRegistry {
  static made: FakeRegistry[] = [];
  private watched: object[] = [];
  readonly pinned = new Set<object>();
  private readonly freed: (held: null) => void;

  constructor(freed: (held: null) => void) {
    this.freed = freed;
    FakeRegistry.made.push(this);
  }

  register(held: object): void {
    this.watched.push(held);
  }

  pinFirst(): void {
    const [first] = this.watched;
    if (first) this.pinned.add(first);
  }

  sweep(): () => void {
    const dying = this.watched.filter((held) => !this.pinned.has(held));
    this.watched = this.watched.filter((held) => this.pinned.has(held));
    return () => {
      for (const _ of dying) this.freed(null);
    };
  }
}

function watched() {
  FakeRegistry.made = [];
  vi.stubGlobal('FinalizationRegistry', FakeRegistry);
  const any = vi.fn();
  const full = vi.fn();
  const stop = watchCollections({ any, full });
  const [young, old] = FakeRegistry.made;
  const nextTask = () => Promise.resolve();
  const minor = async () => {
    young?.sweep()();
    await nextTask();
  };
  const major = async () => {
    const report = { old: old?.sweep(), young: young?.sweep() };
    report.old?.();
    report.young?.();
    await nextTask();
  };
  const majorYoungFirst = async () => {
    const report = { old: old?.sweep(), young: young?.sweep() };
    report.young?.();
    report.old?.();
    await nextTask();
  };
  const pinYoung = () => young?.pinFirst();
  return { any, full, stop, minor, major, majorYoungFirst, pinYoung };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('watchCollections when the engine keeps a canary alive', () => {
  it('keeps counting after the young canary it armed stays reachable', async () => {
    vi.useFakeTimers();
    const { any, minor, pinYoung } = watched();
    pinYoung();
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(250);
      await minor();
    }
    expect(any.mock.calls.length).toBeGreaterThanOrEqual(4);
  });

  it('counts one collection however many young canaries it frees', async () => {
    vi.useFakeTimers();
    const { any, minor } = watched();
    vi.advanceTimersByTime(1000);
    await minor();
    expect(any).toHaveBeenCalledTimes(1);
  });
});

describe('watchCollections', () => {
  it('reports minor collections and never calls them full', async () => {
    const { any, full, minor } = watched();
    for (let i = 0; i < 5; i++) await minor();
    expect(any).toHaveBeenCalledTimes(5);
    expect(full).not.toHaveBeenCalled();
  });

  it('reports a full collection once its old canaries have been let go', async () => {
    const { any, full, minor, major } = watched();
    await minor();
    await minor();
    await major();
    expect(full).toHaveBeenCalledTimes(1);
    expect(any).toHaveBeenCalledTimes(3);
  });

  it('counts one full collection once, however many old canaries it frees', async () => {
    const { full, minor, major } = watched();
    for (let i = 0; i < 6; i++) await minor();
    await major();
    expect(full).toHaveBeenCalledTimes(1);
  });

  it('reports full collections that follow each other', async () => {
    const { full, minor, major } = watched();
    for (let i = 0; i < 3; i++) await minor();
    await major();
    await major();
    expect(full).toHaveBeenCalledTimes(2);
  });

  it('reports each full collection whichever registry the browser reports first', async () => {
    const { full, minor, major, majorYoungFirst } = watched();
    for (let i = 0; i < 3; i++) await minor();
    await majorYoungFirst();
    await major();
    expect(full).toHaveBeenCalledTimes(2);
  });

  it('goes quiet once stopped', async () => {
    const { any, full, stop, minor, major } = watched();
    await minor();
    await minor();
    stop();
    await minor();
    await major();
    expect(any).toHaveBeenCalledTimes(2);
    expect(full).not.toHaveBeenCalled();
  });
});

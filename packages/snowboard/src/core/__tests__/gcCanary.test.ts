import { afterEach, describe, expect, it, vi } from 'vitest';

import { watchCollections } from '../gcCanary.ts';

class FakeRegistry {
  static made: FakeRegistry[] = [];
  private watched = 0;
  private readonly freed: (held: null) => void;

  constructor(freed: (held: null) => void) {
    this.freed = freed;
    FakeRegistry.made.push(this);
  }

  register(): void {
    this.watched += 1;
  }

  sweep(): () => void {
    const dying = this.watched;
    this.watched = 0;
    return () => {
      for (let i = 0; i < dying; i++) this.freed(null);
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
  const minor = () => young?.sweep()();
  const major = () => {
    const report = { old: old?.sweep(), young: young?.sweep() };
    report.old?.();
    report.young?.();
  };
  const majorYoungFirst = () => {
    const report = { old: old?.sweep(), young: young?.sweep() };
    report.young?.();
    report.old?.();
  };
  return { any, full, stop, minor, major, majorYoungFirst };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('watchCollections', () => {
  it('reports minor collections and never calls them full', () => {
    const { any, full, minor } = watched();
    for (let i = 0; i < 5; i++) minor();
    expect(any).toHaveBeenCalledTimes(5);
    expect(full).not.toHaveBeenCalled();
  });

  it('reports a full collection once its old canaries have been let go', () => {
    const { any, full, minor, major } = watched();
    minor();
    minor();
    major();
    expect(full).toHaveBeenCalledTimes(1);
    expect(any).toHaveBeenCalledTimes(3);
  });

  it('counts one full collection once, however many old canaries it frees', () => {
    const { full, minor, major } = watched();
    for (let i = 0; i < 6; i++) minor();
    major();
    expect(full).toHaveBeenCalledTimes(1);
  });

  it('reports full collections that follow each other', async () => {
    const { full, minor, major } = watched();
    for (let i = 0; i < 3; i++) minor();
    major();
    await Promise.resolve();
    major();
    expect(full).toHaveBeenCalledTimes(2);
  });

  it('reports each full collection whichever registry the browser reports first', async () => {
    const { full, minor, major, majorYoungFirst } = watched();
    for (let i = 0; i < 3; i++) minor();
    majorYoungFirst();
    await Promise.resolve();
    major();
    expect(full).toHaveBeenCalledTimes(2);
  });

  it('goes quiet once stopped', () => {
    const { any, full, stop, minor, major } = watched();
    minor();
    minor();
    stop();
    minor();
    major();
    expect(any).toHaveBeenCalledTimes(2);
    expect(full).not.toHaveBeenCalled();
  });
});

import { describe, expect, it } from 'vitest';
import { REDUCED_MOTION_QUERY, reducedMotionReader } from '../ui/reducedMotion';

function media(matches: boolean) {
  const asked: string[] = [];
  return {
    asked,
    matchMedia(query: string) {
      asked.push(query);
      return { matches };
    },
  };
}

describe('reducedMotionReader', () => {
  it('reports the reduce preference', () => {
    expect(reducedMotionReader(media(true))()).toBe(true);
    expect(reducedMotionReader(media(false))()).toBe(false);
  });

  it('asks the prefers-reduced-motion query', () => {
    const fake = media(false);
    reducedMotionReader(fake)();
    expect(fake.asked).toEqual([REDUCED_MOTION_QUERY]);
    expect(REDUCED_MOTION_QUERY).toBe('(prefers-reduced-motion: reduce)');
  });

  it('reads the preference afresh each time, so a change applies to the next turn', () => {
    let matches = false;
    const read = reducedMotionReader({ matchMedia: () => ({ matches }) });
    expect(read()).toBe(false);
    matches = true;
    expect(read()).toBe(true);
  });
});

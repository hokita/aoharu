import { describe, expect, it } from 'vitest';

import { INTRO, LOOP } from '../arrangement.ts';
import { LOOKAHEAD_SECONDS, START_LEAD_SECONDS, schedule, startClock } from '../clock.ts';
import { PHRASE_SECONDS } from '../theory.ts';

describe('schedule', () => {
  it('starts the first phrase a moment after the clock starts', () => {
    const { starts } = schedule(startClock(10), 10, false);
    expect(starts).toEqual([{ at: 10 + START_LEAD_SECONDS, phrase: INTRO }]);
  });

  it('schedules each phrase once, when it comes within the look-ahead', () => {
    let clock = startClock(0);
    const seen: number[] = [];
    for (let now = 0; now < PHRASE_SECONDS * 3; now += 0.1) {
      const next = schedule(clock, now, true);
      clock = next.clock;
      for (const start of next.starts) {
        expect(start.at - now).toBeLessThanOrEqual(LOOKAHEAD_SECONDS);
        expect(start.at).toBeGreaterThan(now);
        seen.push(start.at);
      }
    }
    expect(seen).toHaveLength(4);
    seen.forEach((at, index) => {
      expect(at).toBeCloseTo(START_LEAD_SECONDS + index * PHRASE_SECONDS, 9);
    });
  });

  it('follows the arrangement into the loop once the rider starts', () => {
    const first = schedule(startClock(0), 0, false);
    const second = schedule(first.clock, PHRASE_SECONDS, true);
    expect(second.starts.map((start) => start.phrase)).toEqual([LOOP[0]]);
  });

  it('restarts on the beat after the audio clock was held back', () => {
    const first = schedule(startClock(0), 0, true);
    const late = 100;
    const next = schedule(first.clock, late, true);
    expect(next.starts).toHaveLength(1);
    expect(next.starts[0].at).toBeCloseTo(late + START_LEAD_SECONDS, 9);
  });

  it('holds a phrase back until all its stems are ready, then plays it from the next beat', () => {
    const waiting = schedule(startClock(0), 0, false, () => false);
    expect(waiting.starts).toEqual([]);
    const ready = schedule(waiting.clock, 2, false, () => true);
    expect(ready.starts).toEqual([{ at: 2 + START_LEAD_SECONDS, phrase: INTRO }]);
  });

  it('keeps the phrases already ready and stops at the first one that is not', () => {
    const first = schedule(startClock(0), 0, false);
    const ready = (phrase: unknown) => phrase === INTRO;
    const next = schedule(first.clock, PHRASE_SECONDS - 0.5, true, ready);
    expect(next.starts).toEqual([]);
    expect(next.clock).toEqual(first.clock);
  });
});

import { describe, expect, it } from 'vitest';
import { cuesBetween, SCRAPE, scrapeRate, type TrickView } from '../trickCues.ts';

const riding: TrickView = { phase: 'riding', grab: null, grinding: false, speed: 12 };
const air: TrickView = { ...riding, phase: 'air' };

describe('cuesBetween', () => {
  it('thumps on a clean landing and scuffs on a sketchy one', () => {
    expect(cuesBetween(air, { ...riding, phase: 'landed' })).toEqual(['thump']);
    expect(cuesBetween(air, { ...riding, phase: 'wobble' })).toEqual(['scuff']);
  });

  it('whooshes once when a grab starts, not while it is held', () => {
    expect(cuesBetween(air, { ...air, grab: 'indy' })).toEqual(['whoosh']);
    expect(cuesBetween({ ...air, grab: 'indy' }, { ...air, grab: 'indy' })).toEqual([]);
  });

  it('stays quiet while nothing changes, and on a fall', () => {
    expect(cuesBetween(riding, riding)).toEqual([]);
    expect(cuesBetween(air, { ...riding, phase: 'fallen' })).toEqual([]);
  });
});

describe('scrapeRate', () => {
  it('scrapes only while she grinds', () => {
    expect(scrapeRate({ ...riding, grinding: true })).not.toBeNull();
    expect(scrapeRate(riding)).toBeNull();
  });

  it('pitches the scrape up with speed, within its range', () => {
    const slow = scrapeRate({ ...riding, grinding: true, speed: 4 }) ?? 0;
    const fast = scrapeRate({ ...riding, grinding: true, speed: 16 }) ?? 0;
    expect(fast).toBeGreaterThan(slow);
    expect(slow).toBeGreaterThanOrEqual(SCRAPE.minRate);
    expect(scrapeRate({ ...riding, grinding: true, speed: 40 })).toBe(SCRAPE.maxRate);
  });
});

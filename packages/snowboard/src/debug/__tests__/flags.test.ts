import { describe, expect, it } from 'vitest';

import { clipForKey, debugView, forcedTier, replaySeconds, showsStats } from '../flags.ts';

describe('debugView', () => {
  it('opens the character viewer with ?debug=viewer', () => {
    expect(debugView('?debug=viewer')).toBe('viewer');
  });

  it('stays closed without the flag or with another value', () => {
    expect(debugView('')).toBeNull();
    expect(debugView('?debug=true')).toBeNull();
    expect(debugView('?viewer')).toBeNull();
  });
});

describe('clipForKey', () => {
  it('maps the number keys 1 to 9 to the clips in button order', () => {
    expect(clipForKey('1')).toBe('stance');
    expect(clipForKey('7')).toBe('ready');
    expect(clipForKey('9')).toBe('grab_melon');
  });

  it('ignores other keys', () => {
    expect(clipForKey('0')).toBeNull();
    expect(clipForKey('a')).toBeNull();
  });
});

describe('replaySeconds', () => {
  it('replays to the second given with ?debug=replay&t=', () => {
    expect(replaySeconds('?debug=replay&t=6.6')).toBe(6.6);
  });

  it('replays to the plan frame at 6.6 s when t is missing or not a positive number', () => {
    expect(replaySeconds('?debug=replay')).toBe(6.6);
    expect(replaySeconds('?debug=replay&t=-1')).toBe(6.6);
    expect(replaySeconds('?debug=replay&t=soon')).toBe(6.6);
  });

  it('stays off without the flag', () => {
    expect(replaySeconds('')).toBeNull();
    expect(replaySeconds('?debug=viewer&t=3')).toBeNull();
  });
});

describe('showsStats', () => {
  it('shows the stats panel only with ?debug=stats', () => {
    expect(showsStats('?debug=stats')).toBe(true);
    expect(showsStats('')).toBe(false);
    expect(showsStats('?debug=viewer')).toBe(false);
  });

  it('combines with the replay', () => {
    const search = '?debug=replay&t=60&debug=stats';
    expect(showsStats(search)).toBe(true);
    expect(replaySeconds(search)).toBe(60);
  });
});

describe('forcedTier', () => {
  it('pins the quality tier named by ?tier=', () => {
    expect(forcedTier('?debug=stats&tier=low')).toBe('low');
    expect(forcedTier('?tier=high')).toBe('high');
  });

  it('leaves the tier to the device without a known tier', () => {
    expect(forcedTier('')).toBeNull();
    expect(forcedTier('?tier=ultra')).toBeNull();
  });
});

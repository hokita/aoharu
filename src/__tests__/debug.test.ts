import { describe, expect, it } from 'vitest';

import { isDebug } from '../core/debug';

describe('isDebug', () => {
  it('is on for ?debug=true', () => {
    expect(isDebug('?debug=true')).toBe(true);
  });

  it('is on wherever the parameter sits in the query string', () => {
    expect(isDebug('?a=1&debug=true&b=2')).toBe(true);
  });

  it('is off with no query string at all', () => {
    expect(isDebug('')).toBe(false);
  });

  // Anything but the exact word is off: a half-remembered ?debug=1 should
  // leave an unreleased game hidden rather than half-revealing it.
  it('is off for values that are not exactly true', () => {
    expect(isDebug('?debug=1')).toBe(false);
    expect(isDebug('?debug=false')).toBe(false);
    expect(isDebug('?debug')).toBe(false);
    expect(isDebug('?nodebug=true')).toBe(false);
  });
});

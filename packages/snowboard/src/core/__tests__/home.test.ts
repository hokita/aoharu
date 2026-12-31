import { describe, expect, it } from 'vitest';

import { homeHref } from '../home.ts';
import { HOME_PATH } from '../quit.ts';

const ORIGIN = 'https://aoharu-34d5b0.web.app';

describe('homeHref', () => {
  it('returns to the debug menu the viewer was opened from', () => {
    expect(homeHref(`${ORIGIN}/?debug=true`, ORIGIN)).toBe('/?debug=true');
  });

  it('returns to the plain home menu it was opened from', () => {
    expect(homeHref(`${ORIGIN}/`, ORIGIN)).toBe('/');
  });

  it('goes home when the page was opened directly', () => {
    expect(homeHref('', ORIGIN)).toBe(HOME_PATH);
  });

  it('goes home from any other page of the site', () => {
    expect(homeHref(`${ORIGIN}/snowboard/?debug=stats`, ORIGIN)).toBe(HOME_PATH);
  });

  it('never sends the player to another site', () => {
    expect(homeHref('https://example.com/?debug=true', ORIGIN)).toBe(HOME_PATH);
  });
});

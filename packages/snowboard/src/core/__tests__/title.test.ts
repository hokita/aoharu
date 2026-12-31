import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { SHORT_TITLE, TITLE } from '../title.ts';

const page = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');

describe('game title', () => {
  it('names the game in full', () => {
    expect(TITLE).toBe("Rin's Alpine Snowboard Dash");
  });

  it('has a short form for narrow places', () => {
    expect(SHORT_TITLE).toBe('Powder Rin');
  });

  it('puts the full name in the browser tab', () => {
    expect(page).toContain(`<title>${TITLE}</title>`);
  });

  it('puts the short name under the home-screen icon', () => {
    expect(page).toContain(`<meta name="apple-mobile-web-app-title" content="${SHORT_TITLE}" />`);
  });
});

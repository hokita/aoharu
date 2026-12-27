import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');

describe('canvas centering', () => {
  it('is done by #app in CSS', () => {
    expect(html).toMatch(/align-items:\s*center/);
    expect(html).toMatch(/justify-content:\s*center/);
  });

  it('is not repeated by Phaser, whose offsets would compound with it', () => {
    expect(main).toMatch(/autoCenter:\s*Phaser\.Scale\.NO_CENTER/);
  });
});

describe('the page behind the canvas', () => {
  it('is one flat colour, with no gradient bands at the sides', () => {
    expect(html).not.toMatch(/gradient\(/);
    expect(html).toMatch(/background:\s*#0f4f9e;/);
  });
});

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

// The canvas is centered in the viewport by exactly one layer.
//
// #app flex-centers it (index.html). Phaser's autoCenter would *also* center
// it, by writing margin-left/margin-top onto the canvas equal to the full gap
// between the canvas and its parent. Flexbox then centers the canvas's margin
// box rather than the canvas, so the two offsets compound and the canvas ends
// up half a gutter to the right of (and below) where either mechanism alone
// would have put it. On a phone that is the whole visible gutter.
//
// Neither file says anything meaningful about centering on its own, so both
// halves of the pairing are asserted here.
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

import { describe, expect, it } from 'vitest';

import { repaintText } from '../ui/fontReady';

/** The two methods repaintText touches, recording what it was told to draw. */
function fakeText(initial: string) {
  return {
    text: initial,
    painted: [] as string[],
    setText(value: string) {
      this.text = value;
      this.painted.push(value);
      return this;
    },
  };
}

describe('repaintText', () => {
  it('draws a new string', () => {
    const target = fakeText('');

    repaintText(target as never, 'ひろ');

    expect(target.text).toBe('ひろ');
  });

  // The reason the helper exists: Phaser's setText returns early on an
  // unchanged string, so a re-render after ensureGlyphs resolves would paint
  // nothing and leave the name in the fallback font for the whole session.
  it('repaints an unchanged string by clearing it first', () => {
    const target = fakeText('ひろ');

    repaintText(target as never, 'ひろ');

    expect(target.painted).toEqual(['', 'ひろ']);
  });
});

import { describe, expect, it } from 'vitest';

import { repaintText } from '../ui/fontReady';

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

  it('repaints an unchanged string by clearing it first', () => {
    const target = fakeText('ひろ');

    repaintText(target as never, 'ひろ');

    expect(target.painted).toEqual(['', 'ひろ']);
  });
});

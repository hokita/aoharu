import { describe, expect, it } from 'vitest';

import { blockTouchSelection } from '../ui/touchSelection';

function fakeRoot(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    style: {
      getPropertyValue: (name: string) => values.get(name) ?? '',
      setProperty: (name: string, value: string) => {
        values.set(name, value);
      },
      removeProperty: (name: string) => {
        const before = values.get(name) ?? '';
        values.delete(name);
        return before;
      },
    },
  };
}

describe('blockTouchSelection', () => {
  it('turns off selection, the long-press callout and the tap highlight', () => {
    const root = fakeRoot();
    blockTouchSelection(root);
    expect(Object.fromEntries(root.values)).toEqual({
      '-webkit-user-select': 'none',
      'user-select': 'none',
      '-webkit-touch-callout': 'none',
      '-webkit-tap-highlight-color': 'transparent',
    });
  });

  it('puts back what was there before, and removes what was not set', () => {
    const root = fakeRoot({ 'user-select': 'text' });
    const release = blockTouchSelection(root);
    release();
    expect(Object.fromEntries(root.values)).toEqual({ 'user-select': 'text' });
  });
});

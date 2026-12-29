import { describe, expect, it } from 'vitest';

import { debugView } from '../flags.ts';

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

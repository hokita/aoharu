import { describe, expect, it } from 'vitest';

import { clipForKey, debugView, riderSource } from '../flags.ts';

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

describe('riderSource', () => {
  it('shows the scripted rider until the Meshy rider is committed', () => {
    expect(riderSource('?debug=viewer')).toBe('scripted');
  });

  it('shows the Meshy rider with ?rider=meshy', () => {
    expect(riderSource('?debug=viewer&rider=meshy')).toBe('meshy');
  });
});

describe('clipForKey', () => {
  it('maps the number keys 1 to 6 to the clips in button order', () => {
    expect(clipForKey('1')).toBe('stance');
    expect(clipForKey('6')).toBe('fall');
  });

  it('ignores other keys', () => {
    expect(clipForKey('7')).toBeNull();
    expect(clipForKey('a')).toBeNull();
  });
});

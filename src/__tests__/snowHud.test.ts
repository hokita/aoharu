import { describe, expect, it } from 'vitest';

import { formatMetres } from '../core/snow/metres';
import { DEBUG_HUD_Y, TRICK_HUD_Y, trickHudLook } from '../ui/snowHudLook';
import { TYPE } from '../ui/typeScale';

describe('formatMetres', () => {
  it('groups thousands and adds the unit', () => {
    expect(formatMetres(1240)).toBe('1,240 m');
    expect(formatMetres(0)).toBe('0 m');
    expect(formatMetres(99_999)).toBe('99,999 m');
  });
});

describe('trickHudLook', () => {
  it('makes a landable trick larger and yellow, and a turning one smaller and dim', () => {
    expect(trickHudLook('safe')).toEqual({ size: TYPE.title, color: '#f5c242', alpha: 1 });
    expect(trickHudLook('landed')).toEqual(trickHudLook('safe'));
    expect(trickHudLook('turning')).toEqual({ size: TYPE.label, color: '#ffffff', alpha: 0.55 });
  });

  it('sits under the distance, clear of the debug line', () => {
    expect(TRICK_HUD_Y).toBeGreaterThan(DEBUG_HUD_Y + 20);
  });
});

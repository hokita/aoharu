import { describe, expect, it } from 'vitest';

import { formatMetres } from '../core/snow/metres';
import { DEBUG_HUD_Y, TRICK_HUD_Y, trickHudLook, trickHudPainter } from '../ui/snowHudLook';
import { TYPE } from '../ui/typeScale';

describe('formatMetres', () => {
  it('groups thousands and adds the unit', () => {
    expect(formatMetres(1240)).toBe('1,240 m');
    expect(formatMetres(0)).toBe('0 m');
    expect(formatMetres(99_999)).toBe('99,999 m');
  });
});

describe('trickHudLook', () => {
  it('makes a landable trick larger and yellow, and a turning one smaller and white, both opaque', () => {
    expect(trickHudLook('safe')).toEqual({ size: TYPE.title, color: '#f5c242' });
    expect(trickHudLook('landed')).toEqual(trickHudLook('safe'));
    expect(trickHudLook('turning')).toEqual({ size: TYPE.label, color: '#ffffff' });
  });

  it('sits under the distance, clear of the debug line', () => {
    expect(TRICK_HUD_Y).toBeGreaterThan(DEBUG_HUD_Y + 20);
  });
});

describe('trickHudPainter', () => {
  function fakeText() {
    const calls: string[] = [];
    const record = (name: string) => () => {
      calls.push(name);
      return text;
    };
    const text = {
      setText: record('setText'),
      setFontSize: record('setFontSize'),
      setStroke: record('setStroke'),
      setColor: record('setColor'),
      setVisible: record('setVisible'),
    };
    return { text, calls };
  }
  const STYLED = ['setText', 'setFontSize', 'setStroke', 'setColor'];
  const styledIn = (calls: string[]) => calls.filter((call) => STYLED.includes(call)).length;

  it('styles the text once while the same readout stays up', () => {
    const { text, calls } = fakeText();
    const paint = trickHudPainter(text);
    for (let frame = 0; frame < 60; frame++) paint({ text: '360', tone: 'turning' });
    expect(styledIn(calls)).toBe(STYLED.length);
  });

  it('restyles when the text or the tone changes', () => {
    const { text, calls } = fakeText();
    const paint = trickHudPainter(text);
    paint({ text: '360', tone: 'turning' });
    paint({ text: '360', tone: 'safe' });
    paint({ text: '360 +20 m', tone: 'landed' });
    expect(styledIn(calls)).toBe(3 * STYLED.length);
  });

  it('hides once, and paints again when the same readout comes back', () => {
    const { text, calls } = fakeText();
    const paint = trickHudPainter(text);
    paint({ text: '180', tone: 'safe' });
    paint(null);
    paint(null);
    paint({ text: '180', tone: 'safe' });
    expect(calls.filter((call) => call === 'setVisible')).toHaveLength(3);
    expect(styledIn(calls)).toBe(2 * STYLED.length);
  });
});

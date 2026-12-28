import { describe, expect, it } from 'vitest';
import { PRIMARY, SURFACES } from '../ui/sheet/surface';
import { contrast, hexToRgb, over, packedToRgb, type Rgb } from './support/contrast';

const WHITE: Rgb = [255, 255, 255];

function glassOverWhite(): Rgb {
  const { fill, alpha } = SURFACES.glass;
  return over(packedToRgb(fill), alpha, WHITE);
}

describe('the glass surface', () => {
  it('keeps ink at 4.5:1 even when pure white art shows through', () => {
    expect(contrast(hexToRgb(SURFACES.glass.ink), glassOverWhite())).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps muted ink at 4.5:1 even when pure white art shows through', () => {
    expect(contrast(hexToRgb(SURFACES.glass.mute), glassOverWhite())).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the paper surface', () => {
  const paper = packedToRgb(SURFACES.paper.fill);

  it('is opaque', () => {
    expect(SURFACES.paper.alpha).toBe(1);
  });

  it('keeps ink and muted ink at 4.5:1', () => {
    expect(contrast(hexToRgb(SURFACES.paper.ink), paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hexToRgb(SURFACES.paper.mute), paper)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('dividers', () => {
  it('stand apart from the surface they sit on', () => {
    for (const surface of Object.values(SURFACES)) {
      const base = over(packedToRgb(surface.fill), surface.alpha, WHITE);
      const line = over(packedToRgb(surface.line), surface.lineAlpha, base);
      expect(contrast(line, base)).toBeGreaterThanOrEqual(1.2);
    }
  });
});

describe('the primary button', () => {
  it('keeps its label at 4.5:1', () => {
    expect(contrast(hexToRgb(PRIMARY.ink), packedToRgb(PRIMARY.fill))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('muted ink on the divider colour, as on a greyed-out button or an unpicked tab', () => {
  it('stays at 4.5:1 on paper', () => {
    const { fill, line, lineAlpha, mute } = SURFACES.paper;
    const ground = over(packedToRgb(line), lineAlpha, packedToRgb(fill));
    expect(contrast(hexToRgb(mute), ground)).toBeGreaterThanOrEqual(4.5);
  });
});

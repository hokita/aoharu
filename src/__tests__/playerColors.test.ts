import { describe, expect, it, vi } from 'vitest';

import { SEAT_COUNT } from '../core/life/room';
import {
  ACCENT_TEXT_CSS,
  CARD_STRESS_WARN,
  CARD_STRESS_WARN_HEX,
  GAIN,
  LOSS,
} from '../scenes/LifeScene';
import { DIM_COLOR, PANEL_ALPHA } from '../ui/life/panelStyle';
import {
  BUTTON_LABEL_CSS,
  BUTTON_STYLE,
  DIM_ALPHA,
  DIM_FLOAT_CSS,
  DIM_INK_CSS,
  FLOAT_STROKE_CSS,
  floatStrokeWidth,
} from '../ui/lifeChrome';
import { cssColor } from '../ui/lifeTextures';
import { PLAYER_COLORS, PLAYER_COLORS_CSS, PLAYER_TEXT_CSS } from '../ui/playerColors';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ roomBackend: { subscribe: vi.fn(), commit: vi.fn() } }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));
vi.mock('../audio/player', () => ({
  audioReady: vi.fn(),
  playSfx: vi.fn(),
  startBgm: vi.fn(),
  stopBgm: vi.fn(),
  stopSfx: vi.fn(),
  unlockAudio: vi.fn(),
}));

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function packedToRgb(n: number): [number, number, number] {
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function hue([r, g, b]: [number, number, number]): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

function luminance([r, g, b]: [number, number, number]): number {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [chan(r), chan(g), chan(b)];
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [l1, l2] = [luminance(a), luminance(b)];
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

function over(
  fg: [number, number, number],
  alpha: number,
  bg: [number, number, number],
): [number, number, number] {
  return [0, 1, 2].map((i) => alpha * fg[i] + (1 - alpha) * bg[i]) as [number, number, number];
}

const DUSK_CITY_ROOF: [number, number, number] = packedToRgb(0x443f5e);
const WORST_CASE_PANEL_BG = over(
  [255, 255, 255],
  PANEL_ALPHA,
  over(packedToRgb(DIM_COLOR), DIM_ALPHA, DUSK_CITY_ROOF),
);

describe('player colours', () => {
  it('gives every seat a colour', () => {
    expect(PLAYER_COLORS_CSS).toHaveLength(SEAT_COUNT);
    expect(PLAYER_COLORS).toHaveLength(SEAT_COUNT);
  });

  it('describes the same colours in both forms', () => {
    expect(PLAYER_COLORS.map((value) => `#${value.toString(16).padStart(6, '0')}`)).toEqual(
      PLAYER_COLORS_CSS,
    );
  });

  it('starts with the board accent, so P1 keeps the colour it always had', () => {
    expect(PLAYER_COLORS_CSS[0]).toBe('#ffb347');
    expect(PLAYER_COLORS[0]).toBe(0xffb347);
  });
});

describe('player text colours', () => {
  it('gives every seat an ink colour too', () => {
    expect(PLAYER_TEXT_CSS).toHaveLength(SEAT_COUNT);
  });

  it('composites the worst-case panel background darker than pure white — the whole reason WORST_CASE_PANEL_BG exists rather than [255,255,255]', () => {
    expect(WORST_CASE_PANEL_BG.every((c) => c < 255)).toBe(true);
    for (const channel of WORST_CASE_PANEL_BG) {
      expect(channel).toBeGreaterThan(240);
      expect(channel).toBeLessThan(255);
    }
  });

  it('holds a readable line against the real worst-case panel — at least 4.5:1, not just 3:1, and not against a background nobody sees', () => {
    for (const css of PLAYER_TEXT_CSS) {
      expect(contrast(hexToRgb(css), WORST_CASE_PANEL_BG)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps each seat the same hue as its board colour, only darker', () => {
    PLAYER_TEXT_CSS.forEach((css, seat) => {
      const boardHue = hue(hexToRgb(PLAYER_COLORS_CSS[seat]));
      const inkHue = hue(hexToRgb(css));
      expect(Math.abs(inkHue - boardHue)).toBeLessThanOrEqual(3);
    });
  });

  it('keeps all four seats visually distinct from each other, not converged into one dark brown', () => {
    for (let i = 0; i < PLAYER_TEXT_CSS.length; i++) {
      for (let j = i + 1; j < PLAYER_TEXT_CSS.length; j++) {
        const hueDelta = Math.abs(
          hue(hexToRgb(PLAYER_TEXT_CSS[i])) - hue(hexToRgb(PLAYER_TEXT_CSS[j])),
        );
        expect(Math.min(hueDelta, 360 - hueDelta)).toBeGreaterThan(20);
      }
    }
  });
});

describe('CARD_STRESS_WARN', () => {
  it('agrees with the number the bar beside it reads directly', () => {
    expect(CARD_STRESS_WARN).toBe(cssColor(CARD_STRESS_WARN_HEX));
  });

  it('holds a readable line against the white stat card', () => {
    expect(contrast(hexToRgb(CARD_STRESS_WARN), [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('ACCENT_TEXT_CSS', () => {
  it('holds a readable line against the real worst-case panel', () => {
    expect(contrast(hexToRgb(ACCENT_TEXT_CSS), WORST_CASE_PANEL_BG)).toBeGreaterThanOrEqual(4.5);
  });

  it('holds a readable line against plain white too', () => {
    expect(contrast(hexToRgb(ACCENT_TEXT_CSS), [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the accent hue, only darker', () => {
    const accentHue = hue(hexToRgb('#ffb347'));
    const inkHue = hue(hexToRgb(ACCENT_TEXT_CSS));
    expect(Math.abs(inkHue - accentHue)).toBeLessThanOrEqual(3);
  });

  it('reads noticeably brighter than the old panel-and-grass compromise (#603800), now that grass is no longer its job', () => {
    expect(luminance(hexToRgb(ACCENT_TEXT_CSS))).toBeGreaterThan(luminance(hexToRgb('#603800')));
  });
});

describe('FLOAT_STROKE_CSS (floating splash text over board art)', () => {
  it('ACCENT_CSS (the floating splashes’ fill) holds a readable line against the stroke', () => {
    expect(contrast(hexToRgb('#ffb347'), hexToRgb(FLOAT_STROKE_CSS))).toBeGreaterThanOrEqual(4.5);
  });

  it('DIM_FLOAT_CSS (入試’s fail-text/detail-line fill) holds a readable line against the stroke', () => {
    expect(contrast(hexToRgb(DIM_FLOAT_CSS), hexToRgb(FLOAT_STROKE_CSS))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('DIM_INK_CSS could not do this job even if it tried', () => {
    expect(contrast(hexToRgb(DIM_INK_CSS), [0, 0, 0])).toBeLessThan(4.5);
  });

  it('floatStrokeWidth scales with font size and never drops below a visible minimum', () => {
    expect(floatStrokeWidth(40)).toBe(4);
    expect(floatStrokeWidth(15)).toBe(2);
    expect(floatStrokeWidth(1)).toBeGreaterThanOrEqual(2);
  });
});

describe('DIM_INK_CSS', () => {
  it('holds a readable line against the real worst-case panel', () => {
    expect(contrast(hexToRgb(DIM_INK_CSS), WORST_CASE_PANEL_BG)).toBeGreaterThanOrEqual(4.5);
  });

  it('holds a readable line against plain white too', () => {
    expect(contrast(hexToRgb(DIM_INK_CSS), [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
  });

  it('stays lighter than DAY_INK, so a dim label still reads as secondary', () => {
    expect(luminance(hexToRgb(DIM_INK_CSS))).toBeGreaterThan(luminance(hexToRgb('#22406b')));
  });
});

describe('GAIN and LOSS', () => {
  it('GAIN holds a readable line against the real worst-case panel', () => {
    expect(contrast(hexToRgb(GAIN), WORST_CASE_PANEL_BG)).toBeGreaterThanOrEqual(4.5);
  });

  it('LOSS holds a readable line against the real worst-case panel', () => {
    expect(contrast(hexToRgb(LOSS), WORST_CASE_PANEL_BG)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('BUTTON_LABEL_CSS', () => {
  it('primary clears 4.5:1 against its own gold fill', () => {
    expect(
      contrast(hexToRgb(BUTTON_LABEL_CSS.primary), packedToRgb(BUTTON_STYLE.primary.fill)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('ghost clears 4.5:1 against its own white fill', () => {
    expect(
      contrast(hexToRgb(BUTTON_LABEL_CSS.ghost), packedToRgb(BUTTON_STYLE.ghost.fill)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('rest clears 4.5:1 against its own white fill', () => {
    expect(
      contrast(hexToRgb(BUTTON_LABEL_CSS.rest), packedToRgb(BUTTON_STYLE.rest.fill)),
    ).toBeGreaterThanOrEqual(4.5);
  });
});

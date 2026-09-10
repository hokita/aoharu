import { describe, expect, it, vi } from 'vitest';

import { SEAT_COUNT } from '../core/life/room';
// The real panel-compositing constants, not a copy of their values: DIM_COLOR
// and PANEL_ALPHA are exported from LifeScene.ts for exactly this reason —
// see their own doc comments there. Importing the scene needs the same mocks
// lifeStatus.test.ts already carries for the same import — vi.mock calls are
// hoisted above every import in this file, static or not.
import {
  ACCENT_TEXT_CSS,
  CARD_STRESS_WARN,
  CARD_STRESS_WARN_HEX,
  DIM_COLOR,
  GAIN,
  LOSS,
  PANEL_ALPHA,
} from '../scenes/LifeScene';
import { BUTTON_LABEL_CSS, BUTTON_STYLE, DIM_ALPHA, DIM_INK_CSS } from '../ui/lifeChrome';
import { cssColor } from '../ui/lifeTextures';
import { PLAYER_COLORS, PLAYER_COLORS_CSS, PLAYER_TEXT_CSS } from '../ui/playerColors';

vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom: vi.fn(), subscribeRoom: vi.fn() }));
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

/** Hue in degrees, the one thing a fill and its darkened ink must still share. */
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

/** WCAG relative luminance. */
function luminance([r, g, b]: [number, number, number]): number {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [chan(r), chan(g), chan(b)];
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

/** WCAG contrast ratio between two colours. */
function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [l1, l2] = [luminance(a), luminance(b)];
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

/** Plain source-over alpha compositing, one channel at a time, sRGB space — the same space Canvas/Phaser blend in. */
function over(
  fg: [number, number, number],
  alpha: number,
  bg: [number, number, number],
): [number, number, number] {
  return [0, 1, 2].map((i) => alpha * fg[i] + (1 - alpha) * bg[i]) as [number, number, number];
}

// A reader never actually sees PLAYER_TEXT_CSS's ink on pure white: every
// overlay panel is PANEL_FILL (white) at PANEL_ALPHA (0.96) drawn over the
// DIM_ALPHA scrim, which itself sits over that stage's own backdrop — see
// LifeScene.ts's buildEventUi/buildStatusUi/etc. and lifeChrome.ts's
// drawBackdrop. A contrast check against literal white certifies a
// background nobody's panel actually composites to, and the darker the
// backdrop under the scrim, the lower the real contrast — pure white is the
// *best* case, never the one to test against.
//
// 社会人 (STAGE_NAMES[4], lifeChrome.ts's SCENES[4]) is the darkest of the
// five stage palettes — a dusk city skyline — and its roof colour (0x443f5e)
// is the darkest single fill among all five stages' sky/building/tree/grass
// colours, so it is the worst case a panel can composite over. Composited by
// hand here (DIM_COLOR/DIM_ALPHA, then PANEL_FILL/PANEL_ALPHA on top) rather
// than importing lifeChrome.ts's private SCENES table, which isn't exported.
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

  // Phaser wants a number for a fill and a string for text; the two forms
  // describing different colours would split a player's identity in half.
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

// PLAYER_COLORS_CSS is a fill colour — bright on purpose, for a pawn on
// grass or a chip on cream. Set as text directly on an overlay panel, those
// same values sit at 1.6–2.3:1, under half of what a name has to be for
// someone to read it. PLAYER_TEXT_CSS is the second table that exists for
// exactly that second job — never a fill.
describe('player text colours', () => {
  it('gives every seat an ink colour too', () => {
    expect(PLAYER_TEXT_CSS).toHaveLength(SEAT_COUNT);
  });

  it('composites the worst-case panel background darker than pure white — the whole reason WORST_CASE_PANEL_BG exists rather than [255,255,255]', () => {
    expect(WORST_CASE_PANEL_BG.every((c) => c < 255)).toBe(true);
    // Sanity-checks the composite lands in the ballpark the doc comment
    // above claims, not just "less than 255".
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
      // A few degrees of slack: the search that picked these values holds
      // hue exactly, but a future hand-edit staying "recognisably the same
      // hue" (the brief's own words) is the invariant worth locking in, not
      // floating-point equality.
      expect(Math.abs(inkHue - boardHue)).toBeLessThanOrEqual(3);
    });
  });

  it('keeps all four seats visually distinct from each other, not converged into one dark brown', () => {
    for (let i = 0; i < PLAYER_TEXT_CSS.length; i++) {
      for (let j = i + 1; j < PLAYER_TEXT_CSS.length; j++) {
        const hueDelta = Math.abs(
          hue(hexToRgb(PLAYER_TEXT_CSS[i])) - hue(hexToRgb(PLAYER_TEXT_CSS[j])),
        );
        // Adjacent hues (orange/red) sit 35° apart on the wheel; anything
        // holding most of that gap is still plainly two different colours.
        expect(Math.min(hueDelta, 360 - hueDelta)).toBeGreaterThan(20);
      }
    }
  });
});

// CARD_STRESS_WARN drives ストレス's number on the stat card; the bare
// 0xd64545 six lines away in LifeScene.ts used to drive the bar right beside
// it — one signal in two hand-typed spellings, with nothing making sure a
// retune of one reached the other. Both are now derived from
// CARD_STRESS_WARN_HEX, so this can only fail again if a future edit
// reintroduces a second literal.
describe('CARD_STRESS_WARN', () => {
  it('agrees with the number the bar beside it reads directly', () => {
    expect(CARD_STRESS_WARN).toBe(cssColor(CARD_STRESS_WARN_HEX));
  });

  // Measured at 4.38:1 pre-fix — under 4.5:1 by a hair, on the one surface
  // (the white stat card) both this text and the bar beside it sit on.
  it('holds a readable line against the white stat card', () => {
    expect(contrast(hexToRgb(CARD_STRESS_WARN), [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
  });
});

// Every stage palette's grass, both gradient stops — lifeChrome.ts's own
// SCENES table isn't exported, so these are copied by hand from it, in
// STAGE_NAMES order. The splashes below float directly over whichever of
// these the board happens to be showing, with no panel underneath.
const STAGE_GRASS: Array<[string, string]> = [
  ['#c6e59d', '#a9d585'], // 高校1年
  ['#a5d97f', '#84c268'], // 高校2年
  ['#d8d493', '#bcb474'], // 高校3年
  ['#b3d3a8', '#93bb8d'], // 大学
  ['#8f9a70', '#77835d'], // 社会人 — the darkest of the five
];

// ACCENT_CSS ('#ffb347') set as *text* colour — the stage/job/card/rest/
// payday splashes, 入試's required-score bar, and ゴール！'s title — measured
// at 1.78:1 on a white panel and 1.06–2.27:1 on the board's grass. The same
// fill-doubles-as-ink defect PLAYER_TEXT_CSS exists to close for the seat
// colours, just for the board's own accent. ACCENT_TEXT_CSS is the ink
// variant that exists for exactly that second job — never a fill.
describe('ACCENT_TEXT_CSS', () => {
  it('holds a readable line against the real worst-case panel', () => {
    expect(contrast(hexToRgb(ACCENT_TEXT_CSS), WORST_CASE_PANEL_BG)).toBeGreaterThanOrEqual(4.5);
  });

  it('holds a readable line against every stage grass except 社会人 — see its own doc comment for why that one is flagged, not fixed', () => {
    for (const [top, bot] of STAGE_GRASS.slice(0, 4)) {
      for (const tone of [top, bot]) {
        expect(contrast(hexToRgb(ACCENT_TEXT_CSS), hexToRgb(tone))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  // Not a passing assertion — a guardrail. This documents the known,
  // reported shortfall on 社会人's own dusk-olive grass (see the doc comment
  // above ACCENT_TEXT_CSS and the sweep report) without either hiding it or
  // pretending it is fixed. Still a large improvement over ACCENT_CSS's own
  // 1.68–2.27:1 there.
  it('falls short of 4.5:1 on 社会人 grass only, but well above the old ACCENT_CSS there', () => {
    const [top, bot] = STAGE_GRASS[4];
    const topContrast = contrast(hexToRgb(ACCENT_TEXT_CSS), hexToRgb(top));
    const botContrast = contrast(hexToRgb(ACCENT_TEXT_CSS), hexToRgb(bot));
    expect(topContrast).toBeLessThan(4.5);
    expect(botContrast).toBeLessThan(4.5);
    expect(topContrast).toBeGreaterThan(3);
    expect(botContrast).toBeGreaterThan(2);
  });

  it('keeps the accent hue, only darker', () => {
    const accentHue = hue(hexToRgb('#ffb347'));
    const inkHue = hue(hexToRgb(ACCENT_TEXT_CSS));
    expect(Math.abs(inkHue - accentHue)).toBeLessThanOrEqual(3);
  });
});

// DIM ('#7f93b3' pre-fix) was never retuned when this file's panels went
// from a dark theme to a near-white one, unlike GAIN/LOSS beside it, whose
// own comments already say they were darkened for exactly this reason.
// DIM_INK_CSS is that retune, shared from lifeChrome.ts so LifeScene and
// LifeLobbyScene can no longer type two copies that drift apart.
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

// GAIN and LOSS's own comments in LifeScene.ts already claimed to be
// "darkened from the old night-panel" colours "so it still holds contrast on
// white" — measured, neither actually did: 3.33:1 and 4.14:1 against plain
// white, 3.09:1 and 3.84:1 against the worst-case composited panel they
// actually sit on. Both darkened again here.
describe('GAIN and LOSS', () => {
  it('GAIN holds a readable line against the real worst-case panel', () => {
    expect(contrast(hexToRgb(GAIN), WORST_CASE_PANEL_BG)).toBeGreaterThanOrEqual(4.5);
  });

  it('LOSS holds a readable line against the real worst-case panel', () => {
    expect(contrast(hexToRgb(LOSS), WORST_CASE_PANEL_BG)).toBeGreaterThanOrEqual(4.5);
  });
});

// ghost and rest sit on an opaque white fill (BUTTON_STYLE); primary sits on
// its own gold fill. Measured pre-fix: ghost 4.42:1, rest 4.04:1 — both
// under 4.5:1. disabled is left alone; see BUTTON_LABEL_CSS's own comment
// for why an inactive control's label is exempt.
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

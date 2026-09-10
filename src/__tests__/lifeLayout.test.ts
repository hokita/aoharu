import { describe, expect, it } from 'vitest';

import { STAGE_LENGTH } from '../core/life/board';
import { HEIGHT, WIDTH } from '../gameConfig';
import { TILE_SIZE, TOKEN_RADIUS, tileAngle, tileCenter, tokenCenter } from '../ui/lifeLayout';

const CHIP = TILE_SIZE - 10;

describe('tileCenter', () => {
  it('starts at the top left and ends lower down', () => {
    const first = tileCenter(0);
    const last = tileCenter(STAGE_LENGTH - 1);

    expect(last.y).toBeGreaterThan(first.y);
  });

  it('keeps every square on the canvas', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const { x, y } = tileCenter(index);

      expect(x - CHIP / 2).toBeGreaterThanOrEqual(0);
      expect(x + CHIP / 2).toBeLessThanOrEqual(WIDTH);
      expect(y - CHIP / 2).toBeGreaterThanOrEqual(0);
      expect(y + CHIP / 2).toBeLessThanOrEqual(HEIGHT);
    }
  });

  // The whole point of walking the curve by arc length: a token that moves
  // three squares travels the same distance wherever it is on the board.
  //
  // Measured as a chord, not as arc length, because that is all two centres
  // can tell you — and a chord across a corner is shorter than the arc it
  // subtends (2·52·sin(55/104) ≈ 52.5 against 55 on the straights). So the
  // assertion is a band, not an equality. A spacing bug big enough to matter
  // still fails it, and the no-overlap test below catches the rest.
  it('spaces every square evenly along the path', () => {
    for (let index = 0; index < STAGE_LENGTH - 1; index++) {
      const a = tileCenter(index);
      const b = tileCenter(index + 1);
      const gap = Math.hypot(b.x - a.x, b.y - a.y);

      expect(gap).toBeGreaterThan(TILE_SIZE - 6);
      expect(gap).toBeLessThan(TILE_SIZE + 2);
    }
  });

  // Consecutive squares must not overlap, or the path reads as a smear.
  it('never lets two squares touch', () => {
    for (let index = 0; index < STAGE_LENGTH - 1; index++) {
      const a = tileCenter(index);
      const b = tileCenter(index + 1);

      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(CHIP);
    }
  });
});

describe('tokenCenter', () => {
  // There used to be a test here asserting every token sits more than
  // CHIP/2 from its own square's centre — added when pawns once sat *on*
  // the tile's icon and got pushed clear of it. FIX F removed that push
  // (TOKEN_OFFSET dropped from 36 to 1): a pawn scaled to the chip no
  // longer needs to clear the icon by a fixed radius, and forcing it to was
  // exactly what made keeping every square's cluster clear of its
  // neighbours' impossible at this board's spacing (see TOKEN_OFFSET's own
  // comment in lifeLayout.ts, and the sweep report). An occupied square's
  // icon may now sit under a token — accepted, not a regression. That old
  // assertion would fail today and should: it encodes a rule this design no
  // longer follows. The invariant that actually matters — every token stays
  // clear of every *other* token, not just the four sharing its own square
  // — is the global-separation test below, which did not exist before FIX F.
  //
  // Do not reinstate a perpendicular-clearance-from-own-chip assertion
  // without re-deriving TOKEN_OFFSET/CLUSTER from scratch: this comment
  // exists so a future edit does not put back the exact defect FIX F closed.

  // Every index, not a sampled one. Two earlier designs of this function
  // collided seats at a handful of indices each, and a single-index probe
  // caught the second only because index 7 happened to be one of them.
  it('gives all four players their own spot on every square', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const spots = [0, 1, 2, 3].map((seat) => tokenCenter(index, seat));
      const distinct = new Set(spots.map(({ x, y }) => `${x},${y}`));

      expect(distinct.size).toBe(4);
    }
  });

  it('keeps two tokens on one square from overlapping, on every square', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const spots = [0, 1, 2, 3].map((seat) => tokenCenter(index, seat));

      for (let a = 0; a < spots.length; a++) {
        for (let b = a + 1; b < spots.length; b++) {
          const gap = Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y);

          expect(gap).toBeGreaterThan(TOKEN_RADIUS * 2);
        }
      }
    }
  });

  // The test the same-square one above was missing: a token has to clear
  // every *other* occupied slot, not only the three sharing its own square.
  // Two squares distinct in index can still sit close in space — a bend
  // doubles the path back on itself — and the previous cluster geometry
  // (TOKEN_OFFSET 36, CLUSTER 18, against a 30px pawn) failed this
  // catastrophically: an exhaustive same-square-excluded sweep over every
  // one of STAGE_LENGTH*4 slots found squares 14 and 15 at 3.59px apart,
  // not the ~30px a pawn that size needed. FIX F's rescaled pawn (see
  // TOKEN_RADIUS's own comment in lifeLayout.ts) and retuned
  // TOKEN_OFFSET/CLUSTER close that gap to 21.93px — just over the 21px
  // `2*TOKEN_RADIUS` floor, the exact peak of the same exhaustive sweep
  // repeated for the smaller pawn, not a value with room to spare the way
  // the same-square gap above has. Every pair, not a sampled one, for the
  // same reason the same-square test above checks every one.
  it('keeps every occupied slot on the board clear of every other one, not only its own square', () => {
    const slots: { index: number; seat: number; x: number; y: number }[] = [];
    for (let index = 0; index < STAGE_LENGTH; index++) {
      for (const seat of [0, 1, 2, 3]) {
        slots.push({ index, seat, ...tokenCenter(index, seat) });
      }
    }

    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const gap = Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y);

        expect(gap).toBeGreaterThan(TOKEN_RADIUS * 2);
      }
    }
  });

  // On the vertical runs the outward side of the path is off-screen, so the
  // offset has to fold back rather than walk a player off the board.
  it('keeps every token on the canvas, on every square, for every seat', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      for (const seat of [0, 1, 2, 3]) {
        const { x, y } = tokenCenter(index, seat);

        expect(x - TOKEN_RADIUS).toBeGreaterThanOrEqual(0);
        expect(x + TOKEN_RADIUS).toBeLessThanOrEqual(WIDTH);
        expect(y - TOKEN_RADIUS).toBeGreaterThanOrEqual(0);
        expect(y + TOKEN_RADIUS).toBeLessThanOrEqual(HEIGHT);
      }
    }
  });

  it('moves with its square', () => {
    expect(tokenCenter(1, 0).x).not.toBe(tokenCenter(0, 0).x);
  });
});

describe('tileAngle', () => {
  it('lies flat along the first row', () => {
    expect(tileAngle(1)).toBeCloseTo(0, 1);
  });

  it('stays within a half turn either way', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      expect(Math.abs(tileAngle(index))).toBeLessThanOrEqual(Math.PI);
    }
  });
});

import { describe, expect, it } from 'vitest';

import { STAGE_LENGTH } from '../core/life/board';
import { HEIGHT, WIDTH } from '../gameConfig';
import {
  BODY_CENTER_DY,
  BODY_HALF_HEIGHT,
  BODY_HALF_WIDTH,
  HEAD_CENTER_DY,
  HEAD_RADIUS,
  PAWN_HEIGHT,
  PAWN_ORIGIN_Y,
  PAWN_WIDTH,
  TILE_SIZE,
  tileAngle,
  tileCenter,
  tokenCenter,
} from '../ui/lifeLayout';

const CHIP = TILE_SIZE - 10;
const SEATS = [0, 1, 2, 3] as const;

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
      const spots = SEATS.map((seat) => tokenCenter(index, seat));
      const distinct = new Set(spots.map(({ x, y }) => `${x},${y}`));

      expect(distinct.size).toBe(4);
    }
  });

  // FIX G replaced this describe block's two clearance tests. Both of them
  // — same-square separation and the global (cross-square) sweep — used to
  // compare the *distance between two centres* against `2 × TOKEN_RADIUS`.
  // That is a circle-collision check, and the pawn was never a circle: it
  // is `PAWN_WIDTH × PAWN_HEIGHT`, nearly twice as tall as wide. A circle
  // check clears a neighbour approached edge-on (along the narrow axis)
  // exactly as readily as one approached broadside (along the wide axis),
  // which is backwards — and it is why both tests kept passing while an
  // exhaustive re-sweep with real axis-aligned boxes found 76 same-square
  // overlaps and 12 cross-square ones (worst: −16.36px) that the shipped
  // geometry actually had. Rebuilt below as two separate rules, because one
  // rule alone is geometrically impossible for a pawn this size on this
  // board — proved by exhaustive search, not assumed (see the FIX G
  // report):
  //
  // - Tier 1, `boundingBoxesOverlap` below: two tokens on *different*
  //   squares must never have overlapping bounding boxes, full stop. This
  //   is the case that actually misleads a player — two people on
  //   different stops reading as one figure.
  // - Tier 2: four tokens sharing *one* square are allowed to overlap (a
  //   cluster reads as a crowd, and the approved mockup already draws
  //   characters standing on their own tiles) — but no seat's head may be
  //   fully hidden behind a different seat's torso. A hidden head reads as
  //   a missing player, which is the failure that still matters here.

  /** Tier 1's shape check: `true` iff two `PAWN_WIDTH × PAWN_HEIGHT` boxes,
   *  centred on `a` and `b`, overlap at all. */
  function boundingBoxesOverlap(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
    return Math.abs(a.x - b.x) < PAWN_WIDTH && Math.abs(a.y - b.y) < PAWN_HEIGHT;
  }

  // Every pair of slots on the board, not a sampled one — a bend doubles
  // the path back on itself, so two squares distant in index can still sit
  // close in space; sampling only nearby indices is exactly how FIX F's
  // predecessor missed its corner cases.
  it('never lets two tokens on different squares appear as one figure', () => {
    const slots: { index: number; x: number; y: number }[] = [];
    for (let index = 0; index < STAGE_LENGTH; index++) {
      for (const seat of SEATS) slots.push({ index, ...tokenCenter(index, seat) });
    }

    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        if (slots[i].index === slots[j].index) continue;

        expect(boundingBoxesOverlap(slots[i], slots[j])).toBe(false);
      }
    }
  });

  // Tier 2. Seats are drawn in index order in LifeScene (`this.tokens[0]`
  // through `[3]`, same z-depth), so a higher-numbered seat sits visually
  // in front of a lower one sharing its square — this checks every such
  // pair, not just adjacent ones, because any higher seat could hide a
  // lower one's head, not only its immediate neighbour in the stack.
  it("keeps every seat's head visible from whichever other seat is drawn on top of it, on every square", () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      const spots = SEATS.map((seat) => tokenCenter(index, seat));

      for (let back = 0; back < spots.length; back++) {
        for (let front = back + 1; front < spots.length; front++) {
          const dx = Math.abs(spots[back].x - spots[front].x);
          const dy = Math.abs(spots[back].y + HEAD_CENTER_DY - (spots[front].y + BODY_CENTER_DY));

          const headClear =
            dx >= HEAD_RADIUS + BODY_HALF_WIDTH || dy >= HEAD_RADIUS + BODY_HALF_HEIGHT;

          expect(headClear).toBe(true);
        }
      }
    }
  });

  // On the vertical runs the outward side of the path is off-screen, so the
  // offset has to fold back rather than walk a player off the board. The
  // sprite's own display anchor (`PAWN_ORIGIN_Y`) sits near the feet, not
  // the centre, so the box above `tokenCenter`'s (x, y) is taller than the
  // box below it — a symmetric ±PAWN_HEIGHT/2 check would pass a pawn
  // whose head actually clips the top edge.
  it('keeps every token on the canvas, on every square, for every seat', () => {
    for (let index = 0; index < STAGE_LENGTH; index++) {
      for (const seat of SEATS) {
        const { x, y } = tokenCenter(index, seat);

        expect(x - PAWN_WIDTH / 2).toBeGreaterThanOrEqual(0);
        expect(x + PAWN_WIDTH / 2).toBeLessThanOrEqual(WIDTH);
        expect(y - PAWN_ORIGIN_Y * PAWN_HEIGHT).toBeGreaterThanOrEqual(0);
        expect(y + (1 - PAWN_ORIGIN_Y) * PAWN_HEIGHT).toBeLessThanOrEqual(HEIGHT);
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

# 人生ゲーム 見た目の作り直し Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move 人生ゲーム from its night palette to a bright school-grounds look, and grow each stage board from 24 stops to 30.

**Architecture:** Presentation is redrawn from the inside out — board data first, then the geometry that places it, then the textures, then the scenes that arrange them. `src/core/life/` changes in exactly one file (`board.ts`, and only its length and its five board arrays); every reducer, the room validation and the Firestore document shape are untouched. Nothing new is imported: the icons already exist under `public/life-icons`, and every other element is Phaser graphics.

**Tech Stack:** TypeScript, Phaser 3, Vite, vitest, Biome. pnpm.

**Spec:** `docs/superpowers/specs/2026-09-09-life-redesign-design.md` — read it before Task 1. The plan argues from the spec; where this document gives a colour or a coordinate, the spec says why.

## Global Constraints

Exact values, copied from the spec. Every task's requirements implicitly include this section.

- **Canvas:** 420×912 (`WIDTH`, `HEIGHT` in `src/gameConfig.ts`). Safe-area clearance lives in-scene, so every y below is absolute.
- **Board length:** `STAGE_LENGTH = 30`, `GOAL_INDEX = 29`.
- **Chip palette:** every middle square is a cream chip `0xfbf6ec` with stroke `0xe6dbc6`; the hue sits on the icon disc behind a white glyph.
- **Disc colours:** `great 0xf6c344`, `good 0x79cf9b`, `bad 0x9fb3cc`, `terrible 0xe8695f`, heart `0xff9ab8`, card `0xb39bea`, payday `0x6fc9c0`.
- **Endpoint chips:** start `0x4cb87f`, goal `0xef6f8e`, both with a white label, both drawn larger than a middle chip.
- **Panels:** white `0xffffff` at alpha 0.96. Panel text `#22406b`, secondary `#7f93b3`, hint `#8fa2be`.
- **Buttons:** primary gradient `0xffe07a` → `0xf7c948`, stroke `0xe0a92b`, label `#5a4310`. Ghost white, stroke `0xb8d9f7`, label `#4a7bb0`. Rest white, stroke `0xcfe8bd`, label `#5d8a49`.
- **Font:** `Zen Maru Gothic`, replacing `DotGothic16` everywhere.
- **Seeding:** no `Math.random` in any drawing code. Clouds, trees and lit windows derive from a fixed seed or from an index, exactly as `drawBackdrop`'s starfield does today.
- **Commands:** run from this worktree root. `pnpm vitest run <path>` for one file, `pnpm test` for all, `pnpm lint`, `pnpm build` (which runs `tsc --noEmit`).
- **Do not touch:** `src/core/life/state.ts`, `room.ts`, `cards.ts`, `romance.ts`, `jobs.ts`, `exam.ts`, `stats.ts`. If a change seems to need one of them, stop — the work has reached the rules, and it should not have.

---

### Task 1: The board grows to 30 stops

**Files:**
- Modify: `src/core/life/board.ts` (`STAGE_LENGTH`, the five `board:` arrays)
- Test: `src/__tests__/lifeBoard.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `STAGE_LENGTH = 30`, `GOAL_INDEX = 29`. Every later task reads these rather than a literal.

Target composition per stage. Positives (`good + great`) must exceed negatives (`bad + terrible`) — that assertion already exists and is the balance guard.

| stage | good | great | bad | terrible | card | heart | payday | total |
|---|---|---|---|---|---|---|---|---|
| 高校1年 | 10 | 5 | 5 | 2 | 3 | 3 | 0 | 30 |
| 高校2年 | 7 | 6 | 6 | 3 | 3 | 3 | 0 | 30 |
| 高校3年 | 7 | 6 | 6 | 3 | 3 | 3 | 0 | 30 |
| 大学 | 7 | 6 | 6 | 3 | 3 | 3 | 0 | 30 |
| 社会人 | 4 | 6 | 5 | 3 | 3 | 3 | 4 | 30 |

Totals include the two endpoints. `terrible` counts are unchanged from today on every stage — that is deliberate, not an oversight.

- [ ] **Step 1: Update the board tests to the new shape**

In `src/__tests__/lifeBoard.test.ts`, replace these four assertions.

The length test's name still says 24:

```ts
    it('runs from スタート to ゴール over 30 squares', () => {
      expect(stage.board).toHaveLength(STAGE_LENGTH);
      expect(stage.board[0].label).toBe('スタート');
      expect(stage.board[GOAL_INDEX].label).toBe('ゴール');
    });
```

The eventless-square arithmetic gains two more squares (three cards and three hearts, not two each):

```ts
    it('leaves the endpoints, card, heart and payday squares eventless, tiers on the rest', () => {
      expect(stage.board[0].tier).toBeNull();
      expect(stage.board[GOAL_INDEX].tier).toBeNull();
      // Two endpoints, three カードマス and three ハートマス on every board,
      // plus however many 給料マス this stage carries — 社会人 alone has any.
      const paydays = stage.board.filter((square) => square.payday === true).length;
      expect(tiersOf(stage)).toHaveLength(STAGE_LENGTH - 8 - paydays);
    });
```

Card and heart counts go to three:

```ts
    it('has exactly three, neither at an endpoint', () => {
      expect(cardSquares).toHaveLength(3);
      expect(stage.board[0].card).toBeUndefined();
      expect(stage.board[GOAL_INDEX].card).toBeUndefined();
    });
```

(the same `toHaveLength(3)` change in the heart-squares block)

Three カードマス still carry the label `カード` at this point, so the
labelled-square count rises with them. Task 4 takes that label away and drops
this to 2; until then it is five:

```ts
    it('labels only the endpoints and the card squares', () => {
      expect(stage.board.filter((square) => square.label.length > 0)).toHaveLength(5);
    });
```

And the halves rule becomes a thirds rule. Replace the whole `puts one in each half of the board` test with this one, and add its twin for card squares in the card-squares describe block:

```ts
    // One per third: a player who rolls badly early and one who sprints
    // should each pass a heart square, or the romance is decided by the die
    // rather than the board. Three squares over three thirds says that more
    // evenly than two over two halves did.
    it('puts one in each third of the board', () => {
      const at = stage.board.flatMap((square, index) => (square.heart === true ? [index] : []));
      const third = STAGE_LENGTH / 3;

      expect(at.filter((index) => index < third)).toHaveLength(1);
      expect(at.filter((index) => index >= third && index < third * 2)).toHaveLength(1);
      expect(at.filter((index) => index >= third * 2)).toHaveLength(1);
    });
```

- [ ] **Step 2: Run the tests to watch them fail**

Run: `pnpm vitest run src/__tests__/lifeBoard.test.ts`
Expected: FAIL — `expected [ … ] to have a length of 30 but got 24`, on all five stages.

- [ ] **Step 3: Raise STAGE_LENGTH**

In `src/core/life/board.ts`:

```ts
/** Every stage board is exactly this long; lifeLayout's geometry assumes it. */
export const STAGE_LENGTH = 30;
```

- [ ] **Step 4: Rewrite 高校1年's board**

`ends()` still wraps the middle, so this array is 28 entries:

```ts
    board: ends([
      tile('good'),
      tile('great'),
      tile('bad'),
      cardTile(),
      tile('good'),
      tile('terrible'),
      heartTile(),
      tile('great'),
      tile('bad'),
      tile('good'),
      tile('good'),
      tile('bad'),
      tile('great'),
      tile('good'),
      heartTile(),
      cardTile(),
      tile('terrible'),
      tile('good'),
      tile('bad'),
      tile('good'),
      tile('great'),
      tile('good'),
      heartTile(),
      tile('bad'),
      tile('good'),
      cardTile(),
      tile('good'),
      tile('great'),
    ]),
```

That puts カード at board indices 4/16/26 and ハート at 7/15/23 — one of each per third.

- [ ] **Step 5: Rewrite the other four boards to the table above**

Keep each stage's existing sequence and insert into it rather than starting over: the order of tiers within a board is the stage's own texture, and rewriting it wholesale loses tuning the earlier specs paid for. Per stage insert one `cardTile()`, one `heartTile()`, and the tiered squares from the table, placing the new カード and ハート so that each lands in a different third of the 30. For 社会人 also insert a fourth `paydayTile()`, keeping the four spread one per quarter.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `pnpm vitest run src/__tests__/lifeBoard.test.ts`
Expected: PASS. If `lands on a good square more often than a bad one` fails, a stage's insert did not match the table — fix the board, never the assertion.

- [ ] **Step 7: Run the full suite**

Run: `pnpm test`
Expected: PASS, including `lifeState`, `lifeRoom` and `lifeLayout`. `lifeLayout` still passes here because the old grid arithmetic happily addresses 30 indices — it just runs off the bottom of the canvas, which Task 2 fixes. If any `lifeState` or `lifeRoom` test fails, stop: the change has reached the rules.

- [ ] **Step 8: Commit**

```bash
git add src/core/life/board.ts src/__tests__/lifeBoard.test.ts
git commit -m "人生ゲーム: ますを24から30にふやす"
```

---

### Task 2: The path becomes a curve

**Files:**
- Modify: `src/ui/lifeLayout.ts` (whole file)
- Test: `src/__tests__/lifeLayout.test.ts`

**Interfaces:**
- Consumes: `STAGE_LENGTH` from Task 1.
- Produces: `tileCenter(index): {x, y}`, `tokenCenter(index, seat): {x, y}`, `connectorCenter(index): {x, y}`, `connectorAngle(index): number`, `tileAngle(index): number`, `TILE_SIZE = 54`, `TOKEN_RADIUS`. `COLUMNS` is **removed** — it is meaningless on a curve and is used nowhere outside this file and its test.

`TILE_SIZE` stays the spacing between stops so `lifeTextures`' existing `CHIP_SIZE = TILE_SIZE - 10` keeps working and yields the 44px chip the spec asks for.

- [ ] **Step 1: Replace the layout tests**

Three tests assert grid facts that no longer exist (`turns back on itself at the end of a row`, `runs the second row right to left`, `centres the board horizontally`, and the two `connectorAngle` row tests). Replace the whole file's grid-specific tests with curve properties:

```ts
import { describe, expect, it } from 'vitest';

import { STAGE_LENGTH } from '../core/life/board';
import { HEIGHT, WIDTH } from '../gameConfig';
import {
  connectorAngle,
  connectorCenter,
  TILE_SIZE,
  TOKEN_RADIUS,
  tileAngle,
  tileCenter,
  tokenCenter,
} from '../ui/lifeLayout';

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
  it('parks the token off the square centre', () => {
    const centre = tileCenter(5);
    const token = tokenCenter(5, 0);

    expect(Math.hypot(token.x - centre.x, token.y - centre.y)).toBeGreaterThan(CHIP / 2);
  });

  it('gives all four players their own spot', () => {
    const spots = [0, 1, 2, 3].map((seat) => tokenCenter(7, seat));
    const distinct = new Set(spots.map(({ x, y }) => `${x},${y}`));

    expect(distinct.size).toBe(4);
  });

  it('keeps two tokens on one square from overlapping', () => {
    const spots = [0, 1, 2, 3].map((seat) => tokenCenter(7, seat));

    for (let a = 0; a < spots.length; a++) {
      for (let b = a + 1; b < spots.length; b++) {
        const gap = Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y);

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

describe('connectorCenter', () => {
  it('sits midway between the two squares it joins', () => {
    const a = tileCenter(0);
    const b = tileCenter(1);
    const joint = connectorCenter(0);

    expect(joint.x).toBeCloseTo((a.x + b.x) / 2);
    expect(joint.y).toBeCloseTo((a.y + b.y) / 2);
  });

  it('has one joint per gap, all on the canvas', () => {
    for (let index = 0; index < STAGE_LENGTH - 1; index++) {
      const { x, y } = connectorCenter(index);

      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(WIDTH);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(HEIGHT);
    }
  });
});

describe('connectorAngle', () => {
  it('points right along the first row', () => {
    expect(connectorAngle(0)).toBeCloseTo(0);
  });

  it('turns through the whole path', () => {
    const angles = new Set<number>();
    for (let index = 0; index < STAGE_LENGTH - 1; index++) {
      angles.add(Math.round(connectorAngle(index) * 10));
    }

    expect(angles.size).toBeGreaterThan(3);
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
```

- [ ] **Step 2: Run the tests to watch them fail**

Run: `pnpm vitest run src/__tests__/lifeLayout.test.ts`
Expected: FAIL — `tileAngle` is not exported, and `spaces every square evenly along the path` fails on the grid's row breaks.

- [ ] **Step 3: Rewrite lifeLayout.ts**

```ts
// Geometry for the game board. Pure on purpose, like menuLayout: the scene
// has to place STAGE_LENGTH squares on a serpentine, and that arithmetic is
// worth testing without a Phaser canvas in the room.
//
// The path is built once at module load: eight waypoints, quadratic fillets
// at the corners, sampled densely, then cut into STAGE_LENGTH points of equal
// arc length. Equal arc length is the point — a token that moves three
// squares travels the same distance wherever it is, corners included.

import { STAGE_LENGTH } from '../core/life/board';
import { WIDTH } from '../gameConfig';

interface Point {
  x: number;
  y: number;
}

interface Slot extends Point {
  /** The tangent at this point, for the chip's rotation. */
  angle: number;
}

/** Spacing between stops. lifeTextures derives CHIP_SIZE from it. */
export const TILE_SIZE = 54;
export const TOKEN_RADIUS = 15;

/**
 * Four rows, left to right and back. An even row count means the path ends
 * on the side it began, so ゴール sits bottom-left: 30 stops do not fit three
 * rows without shrinking every chip below the size its icon needs.
 */
const WAYPOINTS: Point[] = [
  { x: 44, y: 218 },
  { x: 376, y: 218 },
  { x: 376, y: 350 },
  { x: 44, y: 350 },
  { x: 44, y: 482 },
  { x: 376, y: 482 },
  { x: 376, y: 614 },
  { x: 44, y: 614 },
];

/** Corner radius. Must not exceed half the shortest run (the 132px drops). */
const CORNER = 52;
/** How finely the curve is sampled before it is measured, in pixels. */
const STEP = 2;

/**
 * Sample the serpentine: straight runs joined by quadratic fillets.
 *
 * A quadratic Bézier stays inside the triangle of its three points, so —
 * unlike a spline through the same waypoints — this can never bulge past a
 * corner. That matters: the waypoints already sit 44px from the canvas edge,
 * and a spline's overshoot put chips off the screen.
 */
function samplePath(points: Point[]): Point[] {
  const out: Point[] = [{ ...points[0] }];
  const push = (x: number, y: number): void => {
    const last = out[out.length - 1];
    if (Math.hypot(x - last.x, y - last.y) > 0.01) out.push({ x, y });
  };
  const unit = (a: Point, b: Point) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len, len };
  };
  const runTo = (target: Point): void => {
    const from = out[out.length - 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(target.x - from.x, target.y - from.y) / STEP));
    for (let k = 1; k <= steps; k++) {
      push(from.x + (target.x - from.x) * (k / steps), from.y + (target.y - from.y) * (k / steps));
    }
  };

  for (let i = 1; i < points.length - 1; i++) {
    const into = unit(points[i - 1], points[i]);
    const outOf = unit(points[i], points[i + 1]);
    const r = Math.min(CORNER, into.len / 2, outOf.len / 2);
    const a = { x: points[i].x - into.x * r, y: points[i].y - into.y * r };
    const b = { x: points[i].x + outOf.x * r, y: points[i].y + outOf.y * r };

    runTo(a);

    const arc = Math.max(6, Math.ceil((r * 1.6) / STEP));
    for (let k = 1; k <= arc; k++) {
      const t = k / arc;
      const mt = 1 - t;
      push(
        mt * mt * a.x + 2 * mt * t * points[i].x + t * t * b.x,
        mt * mt * a.y + 2 * mt * t * points[i].y + t * t * b.y,
      );
    }
  }

  runTo(points[points.length - 1]);
  return out;
}

/** Cut a sampled path into `count` points of equal arc length. */
function equalSteps(samples: Point[], count: number): Slot[] {
  const cumulative = [0];
  for (let i = 1; i < samples.length; i++) {
    cumulative.push(
      cumulative[i - 1] +
        Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y),
    );
  }

  const total = cumulative[cumulative.length - 1];
  const slots: Slot[] = [];
  let at = 0;

  for (let k = 0; k < count; k++) {
    const want = (total * k) / (count - 1);
    while (at < cumulative.length - 2 && cumulative[at + 1] < want) at++;
    const span = cumulative[at + 1] - cumulative[at] || 1;
    const f = (want - cumulative[at]) / span;
    const a = samples[at];
    const b = samples[at + 1];
    slots.push({
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    });
  }

  return slots;
}

const SLOTS = equalSteps(samplePath(WAYPOINTS), STAGE_LENGTH);

/** Centre of the nth square. */
export function tileCenter(index: number): Point {
  const { x, y } = SLOTS[index];
  return { x, y };
}

/** Which way the path runs through the nth square, as a rotation. */
export function tileAngle(index: number): number {
  return SLOTS[index].angle;
}

/** Distance from a square's centre out to the token cluster's centre. */
const TOKEN_OFFSET = 36;
/** Half the pitch of the 2x2 cluster the four seats sit in. */
const CLUSTER = 18;
/** How close to the canvas edge a token may sit before it folds back. */
const EDGE = TOKEN_RADIUS + 8;

/**
 * Where player `seat`'s token sits on square `index`.
 *
 * Offset perpendicular to the path rather than at the centre, for two
 * reasons: a token in the middle covers the icon, which is the only thing a
 * square says; and four players sharing a square have to read as four tokens,
 * not one blob. Seat parity picks the side and seat pairs stagger along the
 * path, so all four land apart.
 *
 * A side that would put the token off the canvas folds to the other one —
 * on the vertical runs the outward side is off-screen entirely.
 */
export function tokenCenter(index: number, seat: number): Point {
  const { x, y, angle } = SLOTS[index];
  const nx = Math.cos(angle + Math.PI / 2);
  const ny = Math.sin(angle + Math.PI / 2);
  // All four seats sit on ONE side of the path, in a 2x2 cluster: two along
  // it, two across it. Splitting them across both sides looks tidier but
  // cannot survive the vertical runs, where one side is off the canvas
  // entirely — a seat folded to the surviving side lands exactly on top of
  // whichever seat was already there.
  //
  // The cluster's four corners are 2*CLUSTER apart edge-on and more
  // diagonally, which clears 2*TOKEN_RADIUS with room to spare.
  const along = seat < 2 ? -CLUSTER : CLUSTER;
  const across = seat % 2 === 0 ? -CLUSTER : CLUSTER;

  // Which side of the path the cluster sits on: the one that fits. Measured
  // at the cluster's outermost corner, so the whole 2x2 is on the canvas or
  // none of it is.
  const reach = x + nx * (TOKEN_OFFSET + CLUSTER);
  const side = reach < EDGE || reach > WIDTH - EDGE ? -1 : 1;

  return {
    x: x + nx * (TOKEN_OFFSET + across) * side + Math.cos(angle) * along,
    y: y + ny * (TOKEN_OFFSET + across) * side + Math.sin(angle) * along,
  };
}

/** Midpoint of the gap between square `index` and `index + 1`. */
export function connectorCenter(index: number): Point {
  const a = SLOTS[index];
  const b = SLOTS[index + 1];

  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Which way the path runs through that gap, as a rotation for the arrow. */
export function connectorAngle(index: number): number {
  const a = SLOTS[index];
  const b = SLOTS[index + 1];

  return Math.atan2(b.y - a.y, b.x - a.x);
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/__tests__/lifeLayout.test.ts`
Expected: PASS, all of it.

If `keeps every token on the canvas` fails, `TOKEN_OFFSET` and `EDGE` disagree — widen `EDGE`, do not shrink the assertion.

- [ ] **Step 5: Build, to catch the removed export**

Run: `pnpm build`
Expected: PASS. If `COLUMNS` is still imported anywhere, delete the import — it has no meaning on a curve.

- [ ] **Step 6: Commit**

```bash
git add src/ui/lifeLayout.ts src/__tests__/lifeLayout.test.ts
git commit -m "人生ゲーム: ばんめんをまがりみちにする"
```

---

### Task 3: Zen Maru Gothic replaces the pixel face

**Files:**
- Modify: `index.html:36-41`, `src/ui/fontReady.ts:3`
- Grep for: `DotGothic16` across `src/`
- Test: `src/__tests__/fontReady.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: the face every later task's text is measured in. Doing this before the visual work means all subsequent sizing is done in the final font, not re-done after it.

- [ ] **Step 1: Swap the stylesheet**

In `index.html`, change the Google Fonts href to:

```
https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@400;500;700;900&display=swap
```

- [ ] **Step 2: Point fontReady at it**

In `src/ui/fontReady.ts`:

```ts
const FACE = '16px "Zen Maru Gothic"';
```

- [ ] **Step 3: Replace every remaining reference**

Run: `grep -rn "DotGothic16" src/ index.html`

Every hit is a `fontFamily` string. Replace each with `'"Zen Maru Gothic", sans-serif'`. Update the comment in `lifeChrome.fitFontSize` that explains stepping a point at a time "because DotGothic16 is a pixel face and a scaled canvas texture is a blurred one" — the reasoning still holds for a different reason (a scaled canvas texture is blurred regardless), so reword rather than delete.

- [ ] **Step 4: Run the tests**

Run: `pnpm test`
Expected: PASS. `fontReady.test.ts` mocks `document.fonts`, so it does not care which face is named — but it will fail if the constant was renamed rather than retargeted.

- [ ] **Step 5: Look at it**

Run: `pnpm dev`, open 人生ゲーム, and check the result panel's ranking rows and every button label. `fitFontSize` steps down to fit, so nothing should overflow — but a proportional face sets wider than a pixel face at the same size, and labels that used to sit comfortably may now be one step smaller. Note anything that reads badly; do not fix layout here, that is Task 10's job.

- [ ] **Step 6: Commit**

```bash
git add index.html src/
git commit -m "人生ゲーム: まるいフォントにかえる"
```

---

### Task 4: カードマス gets a glyph

**Files:**
- Create: `public/life-icons/card-pickup.svg`
- Modify: `src/ui/lifeTheme.ts` (`LIFE_ICON_FILES`, a new `CARD_THEME`), `src/core/life/board.ts` (`cardTile`)
- Test: `src/__tests__/lifeBoard.test.ts`, `src/__tests__/lifeTheme.test.ts`

**Interfaces:**
- Consumes: `STAGE_LENGTH` from Task 1.
- Produces: `CARD_THEME` — same shape as `HEART_THEME` and `PAYDAY_THEME`: `{ icon, iconTint, fill, stroke, badge }`. Task 6 draws its badge.

カードマス is the one square wearing a text label. In the new look every middle square is an icon on a disc, so it needs a glyph and gives up its label.

- [ ] **Step 1: Update the two tests that count labels**

In `src/__tests__/lifeBoard.test.ts`, the labelled-square count drops to the two endpoints:

```ts
    it('labels only the endpoints', () => {
      expect(stage.board.filter((square) => square.label.length > 0)).toHaveLength(2);
    });
```

and the card-square test loses its label assertion:

```ts
    it('leaves them unlabelled with no tier', () => {
      for (const square of cardSquares) {
        expect(square.label).toBe('');
        expect(square.tier).toBeNull();
      }
    });
```

- [ ] **Step 2: Run to watch it fail**

Run: `pnpm vitest run src/__tests__/lifeBoard.test.ts`
Expected: FAIL — `expected [ … ] to have a length of 2 but got 5` (two endpoints plus three cards).

- [ ] **Step 3: Draw the glyph**

Create `public/life-icons/card-pickup.svg` — a white glyph on a 512 viewBox, matching the eighteen that exist (white fill, no stroke, no colour of its own, because every icon is tinted at use). Two overlapping rounded cards, the back one rotated:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="#fff" d="M181.6 66.6 96.3 111.9a28 28 0 0 0-11.7 37.9l24.2 45.6V152a44 44 0 0 1 44-44h34.1l-5.3-10a28 28 0 0 0-37.9-11.7 28 28 0 0 1 38-19.7zM152.6 140a12 12 0 0 0-12 12v268a12 12 0 0 0 12 12h206.8a12 12 0 0 0 12-12V152a12 12 0 0 0-12-12H152.6zm40 52h126.8a12 12 0 0 1 0 24H192.6a12 12 0 0 1 0-24zm0 64h126.8a12 12 0 0 1 0 24H192.6a12 12 0 0 1 0-24zm0 64h84a12 12 0 0 1 0 24h-84a12 12 0 0 1 0-24z"/></svg>
```

- [ ] **Step 4: Register and theme it**

In `src/ui/lifeTheme.ts`, add to `LIFE_ICON_FILES`:

```ts
  'life-icon-card': 'life-icons/card-pickup.svg',
```

and add the theme beside `HEART_THEME`, following its comment style:

```ts
/**
 * How a カードマス reads on the board.
 *
 * Shaped like a tier's entry so `paintStage` can dress it the same way. It
 * wore a text label until the board became a path of icons; now it carries a
 * glyph like every other square, and purple is the hue left once the four
 * tiers, both endpoints, the pink ハートマス and the teal 給料マス have taken
 * theirs.
 */
export const CARD_THEME = {
  icon: 'life-icon-card',
  iconTint: 0xffffff,
  fill: 0xfbf6ec,
  stroke: 0xe6dbc6,
  badge: 0xb39bea,
};
```

- [ ] **Step 5: Unlabel the square**

In `src/core/life/board.ts`:

```ts
// カードマス wear an icon rather than a label, the way a tier's chip and
// ハートマス do, so they carry no text of their own.
const cardTile = (): Square => ({ label: '', tier: null, card: true });
```

Update the `Square.label` doc comment above the interface — it says "The endpoints and カードマス have one", and now only the endpoints do. Check whether `LIFE_GLYPHS` still reaches `カード` through `CARDS` and `UI_TEXT`; if it does not, add it to `UI_TEXT` rather than putting the label back.

- [ ] **Step 6: Run the tests**

Run: `pnpm vitest run src/__tests__/lifeBoard.test.ts src/__tests__/lifeTheme.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add public/life-icons/card-pickup.svg src/ui/lifeTheme.ts src/core/life/board.ts src/__tests__/
git commit -m "人生ゲーム: カードマスにアイコンをつける"
```

---

### Task 5: The day palette

**Files:**
- Modify: `src/ui/lifeTheme.ts` (`TIER_THEME`, `HEART_THEME`, `PAYDAY_THEME`, `CARD_THEME`)
- Test: `src/__tests__/lifeTheme.test.ts`

**Interfaces:**
- Consumes: `CARD_THEME` from Task 4.
- Produces: the theme table Task 6 draws from. Field names and shape are unchanged — only values move.

The existing tests already assert that every tier has its own fill, its own stroke, and a tint that is not white. Those are the guard; the values below satisfy them.

- [ ] **Step 1: Recolour TIER_THEME**

Every chip is cream, so `fill` and `stroke` are shared and `badge` carries the hue. `iconTint` becomes white on every entry, because the glyph now sits on a coloured disc rather than a dark one.

The `gives every tier its own fill` and `its own stroke` tests will now fail: all four tiers share the cream. That is the design, so **change those two tests to assert on `badge` instead**, which is where the tier's identity moved:

```ts
  // The icon is the only thing a square says; the disc behind it repeats
  // that. Two tiers sharing a disc would make the repeat a lie.
  it('gives every tier its own badge', () => {
    const badges = new Set(TIERS.map((tier) => TIER_THEME[tier].badge));

    expect(badges.size).toBe(TIERS.length);
  });
```

The `gives every tier its own stroke` test beside it breaks identically —
every chip now shares one stroke. **Delete that test** rather than move it:
strokes are deliberately shared, and the badge test above already guards the
thing it was guarding (two tiers reading the same).

Then set the values:

```ts
export const TIER_THEME: Record<
  Tier,
  { icon: string; iconTint: number; fill: number; stroke: number; badge: number }
> = {
  great: {
    icon: 'life-icon-great',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0xf6c344,
  },
  good: {
    icon: 'life-icon-good',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0x79cf9b,
  },
  bad: {
    icon: 'life-icon-bad',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0x9fb3cc,
  },
  terrible: {
    icon: 'life-icon-terrible',
    iconTint: 0xffffff,
    fill: 0xfbf6ec,
    stroke: 0xe6dbc6,
    badge: 0xe8695f,
  },
};
```

- [ ] **Step 2: Recolour the three named squares**

`HEART_THEME` badge `0xff9ab8`, `CARD_THEME` badge `0xb39bea`, `PAYDAY_THEME` badge `0x6fc9c0` — all with `fill: 0xfbf6ec`, `stroke: 0xe6dbc6`, `iconTint: 0xffffff`. Rewrite each block's comment: they currently justify their hue against a dark palette ("pink is the last hue left"), and the reasoning still holds but the neighbours have changed.

- [ ] **Step 3: Recolour the rank medals**

`RANK_MEDAL_TINTS` reads gold/silver/bronze against a dark panel. On white they need more weight: `[0xe0a92b, 0x9aa6bd, 0xc07a45, null]`. The fourth stays `null` — the row number already says 4位, and a booby prize is not the tone.

- [ ] **Step 4: Run the theme tests**

Run: `pnpm vitest run src/__tests__/lifeTheme.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/lifeTheme.ts src/__tests__/lifeTheme.test.ts
git commit -m "人生ゲーム: ますのいろをひるまのいろにする"
```

---

### Task 6: Cream chips and the student pawn

**Files:**
- Modify: `src/ui/lifeTextures.ts` (`CHIP_RADIUS`, the endpoint chips, `drawPawn`)
- Test: `src/__tests__/lifeTextures.test.ts`

**Interfaces:**
- Consumes: `TILE_SIZE = 54` (Task 2), the day palette (Task 5).
- Produces: `PAWN_TEXTURES` unchanged in name and arity — one per seat — but drawn as a student. `CHIP_SIZE` becomes 44 automatically from `TILE_SIZE - 10`.

`lifeTextures`' tests cover only its pure helpers (`badgeTexture`, `cssColor`, `chipGradient`); the drawing is verified by eye in Task 9. Do not invent a canvas harness for it.

- [ ] **Step 1: Soften the chip**

```ts
const CHIP_RADIUS = 13;
```

and set the endpoint chips to the spec's colours, replacing the navy start and purple goal:

```ts
  ensureRoundedRect(scene, tileTexture('start'), CHIP_SIZE + 14, CHIP_SIZE + 14, 17, {
    fill: 0x4cb87f,
    stroke: 0x3da06c,
  });
  ensureRoundedRect(scene, tileTexture('goal'), CHIP_SIZE + 14, CHIP_SIZE + 14, 17, {
    fill: 0xef6f8e,
    stroke: 0xd75a78,
  });
```

- [ ] **Step 2: Check chipGradient still reads**

`chipGradient` lifts the top stop and darkens the bottom, and its comment explains the additive lift exists because "shading a dark fill multiplicatively barely moves it". Cream is not dark, so the lift now clips at 255 and the gradient flattens. Its tests assert the top is lighter and the bottom darker per channel; on `0xfbf6ec` the top stop will clip and the `lightens every channel` test will fail.

Fix by making the lift proportional rather than fixed, so the function works across the range:

```ts
  return { top: lift(shade(fill, 1.06), 6), bottom: shade(fill, 0.9) };
}
```

and update the test's `base` from `0x0e3b2e` to the cream `0xfbf6ec` — the function is now used on light fills, so it should be tested on one.

- [ ] **Step 3: Draw the student**

Grow the canvas and replace `drawPawn`'s body. The texture stays keyed per
seat exactly as now, so `PAWN_TEXTURES` and every `setTexture` call in the
scene keep working.

```ts
const PAWN_WIDTH = 30;
const PAWN_HEIGHT = 44;

/**
 * A student, drawn rather than generated: head, hair, blazer, ribbon, legs.
 *
 * The blazer takes the seat colour — that is what identifies a player, and
 * why PLAYER_COLORS keeps its role. Drawing the pawn instead of shipping four
 * avatar images keeps the four seats to four palettes.
 */
function drawPawn(scene: Phaser.Scene, key: string, color: number): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const cx = PAWN_WIDTH / 2;
  const feet = PAWN_HEIGHT - 3;

  // Ground shadow, so the student stands on the grass instead of floating.
  g.fillStyle(0x000000, 0.28);
  g.fillEllipse(cx, feet + 1, 26, 9);
  // Legs.
  g.fillStyle(0x3d4a63, 1);
  g.fillRoundedRect(cx - 6.5, feet - 12, 5, 12, 2.4);
  g.fillRoundedRect(cx + 1.5, feet - 12, 5, 12, 2.4);
  // Blazer, in the seat colour, rimmed white so it reads on any square.
  g.fillStyle(color, 1);
  g.fillTriangle(cx - 10.5, feet - 11, cx + 10.5, feet - 11, cx, feet - 26);
  g.fillRoundedRect(cx - 10.5, feet - 18, 21, 7.5, 3);
  g.lineStyle(1.8, 0xffffff, 1);
  g.strokeRoundedRect(cx - 10.5, feet - 18, 21, 7.5, 3);
  // Collar and ribbon.
  g.fillStyle(0xffffff, 1);
  g.fillTriangle(cx - 4.5, feet - 25, cx + 4.5, feet - 25, cx, feet - 19.5);
  g.fillStyle(0xe8695f, 1);
  g.fillCircle(cx, feet - 20.5, 2.8);
  // Head, then a hair cap that dips into a fringe.
  g.fillStyle(0xffe2cb, 1);
  g.fillCircle(cx, feet - 33, 10.5);
  g.fillStyle(shade(color, 0.35), 1);
  g.slice(cx, feet - 33, 10.5, Math.PI, 0, false);
  g.fillPath();
  // Eyes and a small smile.
  g.fillStyle(0x3a2c22, 1);
  g.fillCircle(cx - 3.8, feet - 32, 1.6);
  g.fillCircle(cx + 3.8, feet - 32, 1.6);
  g.lineStyle(1.1, 0xcf8f76, 1);
  g.beginPath();
  g.arc(cx, feet - 29.5, 3, 0.2, Math.PI - 0.2, false);
  g.strokePath();

  g.generateTexture(key, PAWN_WIDTH, PAWN_HEIGHT);
  g.destroy();
}
```

The hair uses `shade(color, 0.35)` — the seat colour driven almost to black —
rather than four literal hair colours. One fewer table to keep in step, and
the seat still reads from the hair as well as the blazer.

- [ ] **Step 4: Run the texture tests**

Run: `pnpm vitest run src/__tests__/lifeTextures.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/lifeTextures.ts src/__tests__/lifeTextures.test.ts
git commit -m "人生ゲーム: こまをせいとにする"
```

- [ ] **Step 6 (added by ruling D13): give カードマス its badge**

`badgeTexture`'s parameter type is `Tier | 'heart' | 'payday'` — it never
accepted `'card'`, because until Task 4 that square wore a text label instead
of an icon. Widen it to `Tier | 'heart' | 'card' | 'payday'`, and draw the
badge in the same texture pass that draws the others:

```ts
  drawBadge(scene, badgeTexture('card'), CARD_THEME.badge);
```

Import `CARD_THEME` from `./lifeTheme` alongside the themes already imported.

Without this the scene has no disc to put the カード glyph on. Task 9 wires the
square into `paintStage`'s dress lookup; this is the half that belongs here.

---

### Task 7: Three scenes behind the board

**Files:**
- Modify: `src/ui/lifeChrome.ts` (`drawBackdrop`)
- Test: `src/__tests__/lifeChrome.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `drawBackdrop(scene, stage: number)` — **the signature gains a stage argument**. Task 9 passes the stage; `LifeLobbyScene` passes `0`.

- [ ] **Step 1: Define the five palettes**

One entry per stage, each naming its scene. Values are in the spec's backdrop table; the `treesInFront` flag is what puts 社会人's park in front of its skyline.

```ts
interface ScenePalette {
  scene: 'school' | 'campus' | 'city';
  skyTop: number;
  skyBot: number;
  cloud: number;
  wall: number;
  roof: number;
  window: number;
  tree: number;
  treeDark: number;
  grassTop: number;
  grassBot: number;
  /** The cherry branch, or null on the stages that have none. */
  blossom: number | null;
  /** 社会人 only: a park in front of a skyline, not a schoolyard. */
  treesInFront?: true;
}

/** One per stage, in STAGE_NAMES order. */
const SCENES: ScenePalette[] = [
  {
    scene: 'school', skyTop: 0x7fc7f2, skyBot: 0xd9f0fd, cloud: 0xffffff,
    wall: 0xf6efdf, roof: 0xdcc9a8, window: 0xbcd9f2,
    tree: 0x8dc76c, treeDark: 0x69ab55,
    grassTop: 0xc6e59d, grassBot: 0xa9d585, blossom: 0xf9c2d4,
  },
  {
    scene: 'school', skyTop: 0x4fb6ef, skyBot: 0xc3e9fb, cloud: 0xffffff,
    wall: 0xf6efdf, roof: 0xd9c49c, window: 0xa9d2f0,
    tree: 0x5fb257, treeDark: 0x3f8f46,
    grassTop: 0xa5d97f, grassBot: 0x84c268, blossom: null,
  },
  {
    scene: 'school', skyTop: 0x84b8dd, skyBot: 0xffe6c4, cloud: 0xfff4e4,
    wall: 0xf4e8d4, roof: 0xc9a377, window: 0xe3c9a4,
    tree: 0xe2953f, treeDark: 0xc2702f,
    grassTop: 0xd8d493, grassBot: 0xbcb474, blossom: 0xe8a15c,
  },
  {
    scene: 'campus', skyTop: 0x6f9fe0, skyBot: 0xcfdcf4, cloud: 0xffffff,
    wall: 0xecedf4, roof: 0x8d9bbb, window: 0x7ba4d8,
    tree: 0x6fa88c, treeDark: 0x4f8a72,
    grassTop: 0xb3d3a8, grassBot: 0x93bb8d, blossom: null,
  },
  {
    scene: 'city', treesInFront: true,
    skyTop: 0x7d6aa8, skyBot: 0xf7c98f, cloud: 0xe9b9a8,
    wall: 0x5d5878, roof: 0x443f5e, window: 0xffd08a,
    tree: 0x4f5c4a, treeDark: 0x3b4739,
    grassTop: 0x8f9a70, grassBot: 0x77835d, blossom: null,
  },
];
```

- [ ] **Step 2: Split drawBackdrop into scene builders**

`drawBackdrop` draws, in order: sky gradient, clouds, tree line (unless `treesInFront`), the scene's building, grass, blossom branch, tree line (if `treesInFront`). Three builders — `buildSchool`, `buildCampus`, `buildCity` — take `(g, pal, horizon)` and draw only their building.

Keep the Park–Miller LCG that the starfield uses, seeded the same way, for clouds and tree placement. Which of the city's windows are lit derives from the tower index, not the LCG: `(row * 7 + col * 3 + towerIndex * 5) % 4 === 0` is dark. Both rules exist so the backdrop cannot change between renders.

The horizon sits at `205` on the 912 canvas, so the whole board band (196–636) is on grass.

Distinctness is the requirement, and it is worth stating in a comment where the builders sit: the school owns the flat roof, the rectangular window grid and the clock tower; the campus owns arched windows, four columns under a pediment, and a cupola; neither borrows from the other.

- [ ] **Step 3: Add a backdrop test**

`lifeChrome.test.ts` today only exercises `popIn`, `restOverlay` and
`fitFontSize` — its `fakeScene()` stubs `tweens` and nothing else, so
`drawBackdrop` has never been tested. Add a recorder that captures every
Graphics call by name. A Proxy avoids enumerating Phaser's Graphics surface,
so the test does not break when a builder reaches for a method it did not use
before.

```ts
/**
 * Records every Graphics call drawBackdrop makes, in order.
 *
 * A Proxy rather than a hand-written stub: the three scene builders each use
 * a different slice of the Graphics API, and a stub would have to grow every
 * time one of them reached for a new method.
 */
function recordingScene(): { scene: unknown; calls: string[] } {
  const calls: string[] = [];
  const graphics = new Proxy(
    {},
    {
      get: () => (...args: unknown[]) => {
        calls.push(args.map((a) => JSON.stringify(a)).join(','));
        return graphics;
      },
    },
  );

  return { scene: { add: { graphics: () => graphics } }, calls };
}

describe('drawBackdrop', () => {
  // 高校1年 and 社会人 are a school and a skyline. If they draw the same
  // calls, one of them is a tint of the other, which is the thing this
  // redesign set out to stop.
  it('draws a different scene for 高校1年 than for 社会人', () => {
    const school = recordingScene();
    const city = recordingScene();

    drawBackdrop(school.scene as Parameters<typeof drawBackdrop>[0], 0);
    drawBackdrop(city.scene as Parameters<typeof drawBackdrop>[0], 4);

    expect(city.calls).not.toEqual(school.calls);
  });

  // The backdrop must not twinkle differently on every visit: clouds, trees
  // and lit windows are all seeded. Math.random anywhere in a builder fails
  // exactly here.
  it('draws the same picture every time', () => {
    const first = recordingScene();
    const second = recordingScene();

    drawBackdrop(first.scene as Parameters<typeof drawBackdrop>[0], 4);
    drawBackdrop(second.scene as Parameters<typeof drawBackdrop>[0], 4);

    expect(second.calls).toEqual(first.calls);
  });

  it('draws every stage without reaching past the table', () => {
    for (let stage = 0; stage < STAGE_NAMES.length; stage++) {
      const { scene, calls } = recordingScene();

      drawBackdrop(scene as Parameters<typeof drawBackdrop>[0], stage);

      expect(calls.length).toBeGreaterThan(0);
    }
  });
});
```

This needs `drawBackdrop` and `STAGE_NAMES` added to the file's imports.

- [ ] **Step 4: Run the tests**

Run: `pnpm vitest run src/__tests__/lifeChrome.test.ts`
Expected: PASS.

- [ ] **Step 5: Build, and make the backdrop follow the stage**

Run: `pnpm build`
Expected: FAIL, at `LifeScene` and `LifeLobbyScene` — both call `drawBackdrop(this)`.

`LifeLobbyScene` passes `0`. `LifeScene` needs more than an argument: it calls
`drawBackdrop` once in `create()`, so passing the stage there would paint
高校1年's sky and keep it for the whole game — five backdrops shipping as one.

Give the backdrop the same treatment the board already has. `LifeScene` tracks
`drawnStage` and rebuilds `boardLayer` in `paintStage` when it changes; put the
backdrop in its own container beneath it and rebuild it in the same place, on
the same condition:

```ts
  private backdropLayer!: Phaser.GameObjects.Container;
```

In `create`, build the container before everything else so it sits at the
bottom of the display list. In `paintStage`, when the stage differs from
`drawnStage`, `removeAll(true)` the container and draw into it — the same
teardown the board layer does, for the same reason.

Then `pnpm build` passes.

- [ ] **Step 6: Commit**

```bash
git add src/ui/lifeChrome.ts src/scenes/ src/__tests__/lifeChrome.test.ts
git commit -m "人生ゲーム: ステージごとのけしきをかく"
```

---

### Task 8: Pastel buttons

**Files:**
- Modify: `src/ui/lifeChrome.ts` (`BUTTON_STYLE`, `BUTTON_LABEL_CSS`, `TEXT_STYLE`)

**Interfaces:**
- Consumes: nothing.
- Produces: a `rest` variant alongside `primary` / `ghost` / `disabled`, for やすむ.

- [ ] **Step 1: Recolour the variants**

```ts
export type ButtonVariant = 'primary' | 'ghost' | 'rest' | 'disabled';

const BUTTON_STYLE: Record<ButtonVariant, Parameters<typeof ensureRoundedRect>[5]> = {
  primary: { fill: 0xf7c948, stroke: 0xe0a92b },
  ghost: { fill: 0xffffff, stroke: 0xb8d9f7 },
  rest: { fill: 0xffffff, stroke: 0xcfe8bd },
  disabled: { fill: 0xe4e9f0, raised: false },
};

export const BUTTON_LABEL_CSS: Record<ButtonVariant, string> = {
  primary: '#5a4310',
  ghost: '#4a7bb0',
  rest: '#5d8a49',
  disabled: '#a7b6cd',
};
```

and `TEXT_STYLE`'s colour from `#e8f4ff` to `#22406b` — text now sits on white, not on night.

- [ ] **Step 2: Build and look**

Run: `pnpm build && pnpm dev`
Open the lobby. It uses the same chrome, so it should already read as daytime: bright backdrop, pastel buttons, dark text. Anything still light-on-light here is a hardcoded colour that skipped the tokens — fix it now rather than in Task 12.

- [ ] **Step 3: Commit**

```bash
git add src/ui/lifeChrome.ts
git commit -m "人生ゲーム: ボタンをパステルにする"
```

---

### Task 9: The board paints along the curve

**Files:**
- Modify: `src/scenes/LifeScene.ts` — `drawBoardChrome` (:797), `paintStage` (:845)

**Interfaces:**
- Consumes: `tileCenter`, `tileAngle`, `tokenCenter`, `connectorCenter`, `connectorAngle` (Task 2); the day palette (Task 5); `CARD_THEME` (Task 4).
- Produces: nothing later tasks read.

- [ ] **Step 1: Rotate the chips**

In `paintStage`, every chip image gains `.setRotation(tileAngle(index))`. The icon and badge on top do **not** rotate — a tilted skull reads as a mistake, and the disc is a circle so rotating it is a no-op.

- [ ] **Step 2: Keep the endpoint labels upright**

スタート and ゴール print their label on the chip. The chip rotates; the text must not. On a right-to-left row the tangent is ~180°, which would print ゴール upside down.

- [ ] **Step 3: Draw the path ribbon**

Before the chips, stroke the path itself: a white line of width 54 at alpha 0.38 through every `tileCenter`, with round caps and joins. It sits under the chips and makes the route read as one road rather than thirty stones. The existing direction arrows at `connectorCenter` become redundant against a continuous ribbon — remove them and the `ARROW_TEXTURE` draw, but leave the texture itself in `lifeTextures` if anything else uses it (grep first).

- [ ] **Step 4: Build and look**

Run: `pnpm build && pnpm dev`
Play a stage. Check: chips follow the curve, icons stay upright, ゴール reads correctly, four tokens on one square read as four, and the token walk animation still lands on each square. The walk tweens to `tokenCenter`, which now returns curve points, so it should follow the road without any change to the animation code — confirm that rather than assume it.

- [ ] **Step 5: Commit**

```bash
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: ますをみちにそってならべる"
```

- [ ] **Step 6 (added by ruling D13): dress カードマス**

Task 4 gave カードマス a glyph and emptied its label, but nothing ever taught
`paintStage` to draw it. Its `dress` lookup covers tier, heart and payday and
falls through to a text branch for everything else — so a card square is
currently rendering `''`: a blank chip with no icon and no text. Fix that here.

Add the card branch to the lookup and to the badge key:

```ts
      const dress = square.tier
        ? TIER_THEME[square.tier]
        : square.heart
          ? HEART_THEME
          : square.card
            ? CARD_THEME
            : square.payday
              ? PAYDAY_THEME
              : null;
      if (dress) {
        const key = square.tier ?? (square.heart ? 'heart' : square.card ? 'card' : 'payday');
        this.boardLayer.add(this.add.image(x, y, badgeTexture(key)));
```

Update the comment above the lookup: it currently says "only the endpoints and
カードマス are lettered", which stopped being true in Task 4. Only the endpoints
are lettered now.

Then fix the test that was pinned to the broken behaviour.
`src/__tests__/lifeStatus.test.ts` derives its expected `scene.add.text` count
from squares that are *not* dressed — `!sq.tier && !sq.heart && !sq.payday` —
which currently counts the three blank card squares. Add `&& !sq.card` so it
tracks the real branch again. The expected count drops from 5 to 2, the two
endpoints, which is the point: it should have been 2 ever since Task 4, and the
derivation was measuring the bug rather than the intent.

---

### Task 10: The stat card and the three turn actions

**Files:**
- Modify: `src/scenes/LifeScene.ts` — the layout constants (:280-350) and the HUD build in `create` (:504-700)

**Interfaces:**
- Consumes: everything above.
- Produces: nothing later tasks read.

Replace the stat pills and the five-button band. New constants:

```ts
/** The stat card: six stats, three to a row, on one white panel. */
const CARD_X = 210;
const CARD_Y = 740;
const CARD_WIDTH = 380;
const CARD_HEIGHT = 148;
const STAT_COLUMN_GAP = 126;
const STAT_ROW_Y = [702, 770];
/** The tap hint, inside the card's lower edge. */
const CARD_HINT_Y = 800;

/** The three turn actions: 20px margins, 10px gaps. */
const SPIN_BUTTON_Y = 869;
const SPIN_BUTTON_X = 120;
const SPIN_BUTTON_WIDTH = 200;
const CARDS_BUTTON_X = 270;
const REST_BUTTON_X = 360;
const SMALL_BUTTON_WIDTH = 80;
const TURN_BUTTON_HEIGHT = 62;
```

- [ ] **Step 1: Build the card**

One white rounded rect at `CARD_X, CARD_Y`, with a soft shadow rect 4px below it. Each stat is a tinted disc, its white icon, a `#7f93b3` label above and a `#22406b` value below, left-aligned as a pair so labels line up down each column. ストレス also draws a small bar right of its value.

- [ ] **Step 2: Make the card the ステータス button**

Delete `statusButton` and its `makeButton` call. Set the card image interactive with the same handler `statusButton` had, and add the hint text `タップでみんなのステータス` at `CARD_HINT_Y`.

The guard logic that armed and disarmed ステータス moves to the card image unchanged — including the comment about it never being `disableInteractive`'d. Do not simplify it.

- [ ] **Step 3: Rebuild the three turn buttons**

ルーレット becomes サイコロを振る at `SPIN_BUTTON_X`, 200×62, `primary`, with the die image drawn beside the label rather than above the button. カード and やすむ become 80×62 at their constants, `ghost` and `rest`. Every `pointerdown` handler, every guard, every `setVisible` call keeps its current logic — this task moves and recolours buttons, it does not change when they are live.

- [ ] **Step 4: Build and look**

Run: `pnpm build && pnpm dev`
Check every state the buttons have: your turn, someone else's turn, spectating, a full hand, stress below the やすむ threshold, and the error latch. Each one arms a different subset; a button that is visible when it should not be is a guard that got dropped in the move.

- [ ] **Step 5: Commit**

```bash
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: ステータスをカードにまとめる"
```

---

### Task 11: The ⏸ panel

**Files:**
- Modify: `src/scenes/LifeScene.ts` — a new overlay beside the existing ones

**Interfaces:**
- Consumes: `popIn`, `restOverlay`, `DIM_ALPHA`, `makeButton` from `lifeChrome`.
- Produces: nothing.

- [ ] **Step 1: Build the overlay**

Follow the shape every other overlay in this file uses: a container, a dim `Rectangle` at `DIM_ALPHA`, an inner container, `popIn` on open and `restOverlay` on close. It holds a きゅうけい title, メニューへ, リセット, and とじる.

- [ ] **Step 2: Add the corner button**

A round white button at `(386, 58)` with two pause bars. Opens the panel.

- [ ] **Step 3: Move メニューへ and リセット into it**

Delete `boardResetButton` and the board's メニューへ button, and move their exact handlers onto the panel's buttons. Both keep their current guards.

リセット is still a spectator's only way back to the lobby, and メニューへ is still the escape hatch for a listener that died on a persistent error — so the ⏸ button itself must stay live in the halted state, where most of the board is dead. Check `halted` handling explicitly: if the error latch disables the ⏸ button, the escape hatch is gone and the player is stuck.

- [ ] **Step 4: Test the halted path by hand**

Run: `pnpm dev`, open the board, and trigger the error latch (block the Firestore request in devtools). The error banner should show, the board should be dead, and ⏸ → メニューへ should still work.

- [ ] **Step 5: Commit**

```bash
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: ポーズパネルをつくる"
```

---

### Task 12: The overlays go daytime

**Files:**
- Modify: `src/scenes/LifeScene.ts` (event, hand, status, job, exam, result overlays), `src/ui/lifeEvent.ts`, `src/ui/lifeCards.ts`, `src/scenes/LifeLobbyScene.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: the finished redesign.

This is the bulk of the remaining work and it is mechanical: every panel is a dark rect with light text, and each becomes a white panel with dark text.

- [ ] **Step 1: Sweep for hardcoded colours**

Run: `grep -rn "0x0[0-9a-f]\|#e8f4ff\|#9fb4d8\|0x1[0-9a-f]" src/scenes/ src/ui/`

Each hit is a night-palette literal. Panels become `0xffffff` at 0.96, panel text `#22406b`, secondary `#7f93b3`. Work through them one overlay at a time, building between each.

- [ ] **Step 2: Check the event popup's stat grid**

It shows a value and a delta per stat, with deltas coloured green up and red down. Those two colours were chosen against a dark panel; on white they need darkening — `0x3f9e6a` and `0xd1544a`.

- [ ] **Step 3: Check the result panel**

Ranking rows use `fitFontSize` against a fixed width, and the face changed in Task 3. Test it with the longest realistic row: a ten-character name, a family badge of nine 💍👶, and the award badges.

- [ ] **Step 4: Build, lint, and run the whole suite**

```bash
pnpm build && pnpm lint && pnpm test
```
Expected: all PASS.

- [ ] **Step 5: Play a full game**

Run: `pnpm dev` and play all five stages through to the result panel, with two browser windows so the multiplayer path is exercised. Watch specifically for: the backdrop changing at each stage advance, the token walk across a corner, a カード landing, a ハート landing, a 給料 pass in 社会人, and the exam at 大学.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "人生ゲーム: パネルをひるまのいろにする"
```

---

## Notes for the executor

- **The board is the only model change.** If a task seems to need `state.ts` or `room.ts`, stop and re-read the spec's Non-goals.
- **Stale clients.** `room.ts` rejects a position past `GOAL_INDEX`, so a tab still running the 24-square build reads a position of 25 as a corrupt document and halts. That is the correct behaviour and needs no code — but Task 11's halted-path check is what proves the player can still get out.
- **Pacing is unverified.** Nine turns a stage instead of seven is roughly ten extra turns per player per game. Task 12 Step 5 is the first time anyone plays it. If it drags, say so — the answer may be to send `STAGE_LENGTH` back down, which is one constant and five boards.

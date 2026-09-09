# 人生ゲーム: 見た目の作り直し — design

Approved in conversation, 2026-09-09. The board moves from its night
palette to a bright school-grounds look, and each stage board grows from
24 stops to 30. Visual reference (the sample that was approved):
<https://claude.ai/code/artifact/8b3505e7-dd2c-43de-ad3a-edeac4bac0c6>

## Why

The board reads as a dark grid of chips. Every square carries meaning —
tier icon, card, heart, endpoints — but the presentation is a 4×6 table,
not a journey, and nothing about it says 青春. The redesign makes the
board a path across school grounds, and lengthens it so a stage feels
like a stretch of time rather than seven throws.

## Goals

- One bright, daytime visual language shared by the board, the lobby and
  every overlay.
- A serpentine path with START and GOAL caps, replacing the grid.
- Backdrops that mark where in a life you are: three scenes across the
  five stages.
- Players drawn as students rather than abstract tokens.
- Two visible controls on the board instead of five.
- 30 stops per stage instead of 24.

## Non-goals

- No change to what any square, tier, card, event or stat *does*. The
  reducers, the romance and job systems, and the Firestore document
  shape are untouched apart from the wider position range below.
- No generated art. Every element is drawn — SVG icons already in
  `public/life-icons`, and Phaser graphics for everything else.
- No new stage, no new stat, no new card.
- No animation work beyond keeping existing tweens correct against the
  new geometry.

## What changes, in one line

`STAGE_LENGTH` 24 → 30, `lifeLayout`'s grid arithmetic → a sampled
curve, and every colour in `lifeTheme` / `lifeChrome` / `lifeTextures`
→ a day palette.

## The visual language

### Palette

Tier and endpoint colours, replacing `TIER_THEME` / `HEART_THEME` and
the endpoint fills in `lifeTextures`:

| square | chip | icon disc | icon |
|---|---|---|---|
| `great` | cream `#fbf6ec`, stroke `#e6dbc6` | `#f6c344` | white |
| `good` | same | `#79cf9b` | white |
| `bad` | same | `#9fb3cc` | white |
| `terrible` | same | `#e8695f` | white |
| ハートマス | same | `#ff9ab8` | white |
| カードマス | same | `#b39bea` | white (new glyph — see below) |
| スタート | `#4cb87f` | — | `START` in the day ink |
| ゴール | `#ef6f8e` | — | `GOAL` in the day ink |

The endpoint labels are the day ink, **not** white. An earlier draft of this
table said white, and it was wrong: measured against the caps they sit on,
white gives 2.48:1 on スタート's green and 2.86:1 on ゴール's pink, while the day
ink gives 4.21:1 and 3.64:1. The caps are mid-tone, so light text on them is
the worse choice, not the bolder one. Anyone reading the old line and
"correcting" the code would make both labels harder to read.

Every chip is cream; the hue lives on the disc behind the icon. This is
deliberate: the mockup's charm is a mostly-cream path, but all 28 middle
squares carry an icon, so tinting whole chips would put 28 saturated
tiles on screen. Hue on the disc keeps the cream and keeps each square
readable.

Surfaces: HUD card and overlay panels `#ffffff` at 0.96, panel text
`#22406b`, secondary text `#7f93b3`, hint text `#8fa2be`.

Buttons: primary (サイコロを振る, とじる) gradient `#ffe07a` → `#f7c948`
with stroke `#e0a92b` and label `#5a4310`; secondary (カード) white with
stroke `#b8d9f7`, label `#4a7bb0`; やすむ white with stroke `#cfe8bd`,
label `#5d8a49`.

### カードマス needs a new icon

It is the one square wearing a text label — `cardTile()` sets
`label: 'カード'`, and the chip prints it. In the new look every middle
square is an icon on a disc, so the card square needs a glyph: one new
white SVG under `public/life-icons`, a nineteenth beside the eighteen
that exist, registered in `LIFE_ICON_FILES`.

Consequences worth naming, because they touch a test and a preload:

- `cardTile()`'s label becomes `''`, like `heartTile()`'s already is.
- `lifeBoard.test.ts` asserts exactly four labelled squares per stage
  (two endpoints, two cards). That becomes **two** — the endpoints
  only.
- `LIFE_GLYPHS` loses `カード` from the board-label join. The string is
  still reachable through the card definitions and `UI_TEXT`, so the
  preload set does not actually shrink; confirm that rather than assume
  it.

### Type

`DotGothic16` → `Zen Maru Gothic` (400/500/700/900), loaded the same way
in `index.html`. `fontReady` changes its `FACE` constant to match.

This is not a swap of one name for another. DotGothic16 is a pixel face
at a fixed rhythm; Zen Maru Gothic is proportional and rounder, so every
label measured or fitted at a fixed width needs a look — in particular
`fitFontSize`'s callers, the result panel's ranking rows, and any label
sized to sit inside a button. `LIFE_GLYPHS` keeps doing its job; only
the face it preloads changes.

## The backdrop: three scenes, five stages

`drawBackdrop` gains one builder per scene and one palette per stage.
The high-school years share a scene because they are one place over
time; 大学 and 社会人 do not, because by then the player has left.

| stage | scene | mood |
|---|---|---|
| 高校1年 | school | cherry blossom, bright sky |
| 高校2年 | school | full summer green |
| 高校3年 | school | autumn amber — 受験 |
| 大学 | campus | stone, arches, cool blue |
| 社会人 | city | lit skyline at dusk, seen from a park |

Each scene draws sky gradient → clouds → tree line → building → grass →
(spring only) blossom branch. Two rules keep them distinct:

- **The school owns flat roof, rectangular window grid and clock
  tower.** Neither other scene uses any of the three.
- **The campus owns arched windows, a columned portico under a pediment,
  and a cupola.**
- **社会人 draws its tree line in *front* of the towers** — that stage is
  a park with a city beyond it, not a schoolyard. A `treesInFront` flag
  on the palette selects the order.

Everything is seeded, never `Math.random`: clouds, tree placement and
which of the city's windows are lit all derive from a fixed seed or from
the tower index, for the same reason the current starfield does — the
backdrop must not change between renders, and a static render check
needs a stable picture.

## The board

### Geometry

`lifeLayout` stops being grid arithmetic and becomes a curve. In canvas
coordinates (420×912):

- Eight waypoints, four rows: `(44,218) (376,218) (376,350) (44,350)
  (44,482) (376,482) (376,614) (44,614)`.
- Corners are quadratic fillets of radius 52. A quadratic Bézier stays
  inside the triangle of its three points, so — unlike a spline — the
  path can never bulge past a waypoint, which matters when the waypoints
  already sit 44px from the canvas edge.
- The curve is sampled at ~2px, cumulative arc length is measured, and
  `STAGE_LENGTH` points are taken at equal arc length. Spacing lands at
  ≈55px; chips are 44px, endpoint caps 58px.

Exports keep their signatures so the scene does not change shape:

- `tileCenter(index)` — a point on the curve.
- `tokenCenter(index, seat)` — offset 34px perpendicular to the tangent,
  side chosen by seat parity so four players on one square read as four.
  A side that would leave the canvas flips to the other one: on the
  vertical runs the outward side is off-screen entirely.
- `connectorCenter(index)` / `connectorAngle(index)` — unchanged in
  meaning; on a curve they simply become honest.
- New: `tileAngle(index)` — the tangent, so each chip faces along the
  path.

Four rows is an even count, so the path ends on the side it began and
**ゴール sits bottom-left**. Accepted: the cap is a distinct pink square
wherever it lands, and 30 stops do not fit three rows without shrinking
every chip below the size its icon needs.

Text on a rotated cap is *not* rotated. On a right-to-left row the
tangent is ~180°, which would print `GOAL` upside down.

### Board data

`STAGE_LENGTH` 24 → 30. `GOAL_INDEX` follows. Nothing else hardcodes the
length: `LifeScene`, `state.ts` and `room.ts` all derive from these two.

(Written after 給料マス landed on main. Any square kind added to the
board between this spec and its implementation needs the same treatment
as 給料マス gets below: a row in the table, and a decision about whether
its count scales with the length.)

Six squares are added per stage. 社会人 also carries 給料マス, which no
other stage does, so it splits its six differently:

| | 高校1年–大学 now | after | 社会人 now | after |
|---|---|---|---|---|
| endpoints | 2 | 2 | 2 | 2 |
| カードマス | 2 | 3 | 2 | 3 |
| ハートマス | 2 | 3 | 2 | 3 |
| 給料マス | — | — | 3 | 4 |
| tiered | 18 | 22 | 15 | 18 |
| **total** | **24** | **30** | **24** | **30** |

So the school stages add **one カード, one ハート and four tiered**; 社会人
adds **one カード, one ハート, one 給料 and three tiered**.

給料マス fires on *pass*, not on landing, so a full lap crosses all of
them however long the board is — total salary per stage would be
unchanged while the stage got a third longer, quietly cutting income per
turn. A fourth payday holds the spacing: one per 7.3 playable squares
now, one per 7.0 after. They stay spread, one per quarter of the board.

Added tiered squares are `+2 good, +1 great, +1 bad` on the school
stages and `+1 good, +1 great, +1 bad` on 社会人. **`terrible` counts
stay exactly as they are**, deliberately: a longer board should not also
be a crueller one, and holding the floor fixed lowers the chance of
hitting it per stage. 社会人's positive-over-negative margin is the
tightest on the board — 8 to 7 today — and this widens it to 10 to 8
rather than narrowing it.

Card and heart counts rise so their density holds rather than thinning
across a longer board — and three of each lets the placement rule get
cleaner. **One カード and one ハート in each third of the board**, which
replaces the current "one heart in each half".

Stage 0 becomes, as the worked example:

```
start good great bad CARD good terrible HEART great bad good good bad
great good HEART CARD terrible good bad good great good HEART bad good
CARD good great goal
```

Cards at 4/16/26, hearts at 7/15/23 — one of each per third. Tiered
counts: good 10, great 5, bad 5, terrible 2; positives outnumber
negatives 15 to 7. The other four stages follow the same rule against
their own existing proportions.

## The pawns

`drawPawn` becomes a student: shadow, two legs, blazer, white collar,
red ribbon, head, hair with a fringe, two eyes and a small smile. The
blazer carries the seat colour — that is what identifies a player, so
`PLAYER_COLORS` keeps its current role.

Always upright. The chips rotate along the path; a person does not.

The same drawing, scaled and clipped to a circle, becomes the portrait
in the turn banner.

This removes the four generated avatars from the plan entirely: a pawn
that is code is four palettes, not four image files.

## HUD and controls

The bottom third becomes one white card and three buttons.

- **Stat card** — 380×148 centred at y 740. Six stats, three to a row,
  each an icon disc, a label and a value; ストレス also draws a small
  bar. The card is tappable and opens ステータス, with a hint line inside
  its lower edge. Your own six stats are already printed on it, so
  tapping for everyone else's reads naturally.
- **サイコロを振る** — 200×62 at x 120, the renamed ルーレット, with the
  die drawn beside the label. Same button, same guard logic.
- **カード** — 80×62 at x 270, keeping its `3まい` badge.
- **やすむ** — 80×62 at x 360. It stays on the board because it is a turn
  action and belongs beside the other turn actions.

20px margins, 10px gaps.

**⏸ panel** — a new overlay built exactly like the existing ones
(`popIn` / `restOverlay` / dim + inner container), opened from a round
button at the top right. It holds メニューへ and リセット and a とじる.
リセット is still a spectator's only way back to the lobby, so it is two
taps, never zero.

Header: 青春 wordmark top left, the stage name in a white banner with a
pink underline, the turn banner below it carrying the portrait.

## Overlays

Event, カード, ステータス, 入試 and 結果 panels all move to the day
palette. They already share `lifeChrome`'s panel and button helpers, so
they follow from the token change — but they are the bulk of the work
and should be their own step in the plan, not a footnote to the board.

## Compatibility

`room.ts` rejects a player position past `GOAL_INDEX`. A client still
running the 24-square build therefore reads a position of 25 as a
corrupt document and halts. Hosting is static, so a stale tab mid-game
is the realistic case.

This needs no schema work — the validation is already total and fails
closed rather than crashing — but the plan should confirm the halt path
is the one that fires (error banner, リセット live) rather than anything
that writes.

## Module layout

| file | change |
|---|---|
| `src/core/life/board.ts` | `STAGE_LENGTH` 24 → 30; five 30-square boards. |
| `src/ui/lifeLayout.ts` | Curve replaces the grid; adds `tileAngle`. |
| `src/ui/lifeTheme.ts` | Day palette for tiers, heart, endpoints; registers the new カード glyph. |
| `public/life-icons/` | One new card glyph, white like the rest. |
| `src/ui/lifeTextures.ts` | Cream chips with tinted discs, rotation, softer shadow; `drawPawn` becomes the student. |
| `src/ui/lifeChrome.ts` | Three scene builders + per-stage palettes; pastel button variants. |
| `src/scenes/LifeScene.ts` | HUD layout constants, the stat card, the ⏸ overlay. Guard logic untouched. |
| `src/scenes/LifeLobbyScene.ts` | Follows the same chrome. |
| `index.html`, `src/ui/fontReady.ts` | Zen Maru Gothic. |

## Testing

- `lifeBoard.test.ts` — length becomes `STAGE_LENGTH`-derived (it
  already is); カード and ハート counts 2 → 3; the halves rule becomes
  the thirds rule; the tier-mix and good-majority assertions hold
  unchanged and should be left alone as the guard that the new boards
  are balanced.
- `lifeLayout.test.ts` — the existing properties are the right ones and
  mostly survive: every index in range yields a point inside the canvas,
  consecutive centres are adjacent, seats do not collide. Add: spacing
  between consecutive centres is equal within a tolerance, and
  `tokenCenter` never leaves the canvas.
- `lifeTheme.test.ts` — every tier still resolves to an icon and a
  colour.
- Existing `lifeState` / `lifeRoom` suites keep every assertion they have.
  Some of them hardcode numbers derived from the board length —
  `throughStages` walks `4 * stages` spins of 6 only because 4×6 reached
  the old ゴール at 23, and a `lifeStatus` fixture carries `to: 23`. Those
  are test couplings, not rules: replace each with the constant it meant
  (`Math.ceil(GOAL_INDEX / 6)`, `GOAL_INDEX`) so the next length change
  costs nothing.
- **No file under `src/core/life/` other than `board.ts` changes.** That,
  not "the tests are untouched", is the real guard — a test can couple to
  a constant without the rules coupling to it, and an earlier draft of
  this spec confused the two.

## Out of scope

- Generated character art with distinct hairstyles or uniforms.
- A BGM toggle in the ⏸ panel (there is no sound control today; adding
  one is its own task).
- Any re-balancing of event pools to suit the longer board beyond the
  square counts above.
- Playtesting the new pacing. Nine turns a stage instead of seven is
  roughly ten extra turns per player per game; that wants a real game
  before it is called correct, and the outcome may send the count back.

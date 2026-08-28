# 青鳥 (Bird Game) + Game-Select Menu — Design Spec

## Summary

Replaces the hello-world page with aoharu's first real content: a game-select
menu as the entry screen, and 青鳥 — a Flappy-Bird-like one-tap game — as the
first entry on it. The menu is structured as a registry so each future game is
an additive change: one registry entry plus one scene class.

High scores persist locally now. The stated future direction is scores saved
to a database and shared between users; this spec prepares for that only by
isolating persistence behind one small module, and builds no backend.

## Architecture

Phaser's scene system is the router — one active scene at a time, switched
with `this.scene.start(key)`. No routing library, no multiple pages.

- **`src/games.ts`** (new): static registry, `GameEntry[]` with
  `{ title, tagline, sceneKey, accent }`. The menu renders from this list.
- **`src/scenes/MenuScene.ts`** (new): entry screen; first in `main.ts`'s
  scene array so Phaser auto-starts it.
- **`src/scenes/BirdScene.ts`** (new): the 青鳥 game.
- **`src/main.ts`**: scene array becomes `[MenuScene, BirdScene]`.
- **Deleted**: `src/HelloScene.ts`, `src/greeting.ts`,
  `src/__tests__/greeting.test.ts`. The menu replaces hello world.

### Layer rule

`src/core/` holds pure TypeScript with no Phaser imports; every module there
is unit-tested (red/green TDD). Scenes are glue: they feed `delta` into core
functions and draw the results, and are verified manually in the browser.
Core modules never reach into scenes; scenes never do game math inline.

## Core Modules (pure, TDD'd)

### `core/tuning.ts`

All feel-defining constants in one file: gravity, flap impulse, terminal fall
speed, pipe scroll speed, pipe gap height, spawn spacing, bird size and x
position, pipe width, ground height. No logic — the point is that tuning the
game's feel is edits to one file, and tests for other modules import these
rather than duplicating numbers.

### `core/flight.ts`

The bird's vertical motion.

- `FlightState`: `{ y: number; vy: number }`.
- `createFlight(y)`: initial state.
- `step(state, dtMs)`: applies gravity, clamps to terminal fall speed,
  advances `y`. Returns new state (pure — no mutation).
- `flap(state)`: sets `vy` to the flap impulse (a set, not an add — repeated
  taps must not stack into a launch).
- `tiltOf(state)`: rotation in radians for the visual — nose up briefly after
  a flap, tipping toward straight down as fall speed grows. Pure function of
  `vy` so it needs no extra state.

### `core/pipes.ts`

The scrolling pipe field.

- `Pipe`: `{ x: number; gapCenterY: number; scored: boolean }`.
- `PipesState`: pipes plus distance-since-last-spawn.
- `step(state, dtMs, random)`: scrolls pipes left by speed·dt, spawns a new
  pipe each SPAWN_SPACING px with `gapCenterY` drawn from `random()` and
  clamped so the full gap stays on-screen (clear of ceiling and ground), culls
  pipes fully off the left edge. `random: () => number` is injected so tests
  are deterministic.
- `rectsOf(pipe)`: the pipe's two solid AABBs (top shaft, bottom shaft),
  derived from `gapCenterY` and tuning constants — the single source of truth
  used by both collision and drawing.
- `passedPipe(state, birdX)`: returns pipes whose trailing edge has crossed
  behind the bird and are not yet `scored`, marking them scored. Each pipe
  pair scores exactly once.

### `core/collision.ts`

- `Rect`: `{ x, y, width, height }` (top-left origin).
- `intersects(a, b)`: AABB overlap test. Touching edges do not count as
  overlap.

### `core/score.ts`

- Current-run score: `create()`, `increment(state, n)`. Trivial, but it keeps
  the score's shape shared between scene and tests rather than a bare number
  scattered through the scene.

### `core/highScore.ts`

The persistence seam. localStorage-backed now; the future DB-backed shared
leaderboard replaces only this file.

- `loadBest(gameKey)`: number, `0` when absent or unreadable.
- `saveBest(gameKey, score)`: writes only if `score` beats the stored best;
  returns the resulting best.
- Every localStorage touch is wrapped in try/catch returning safe fallbacks —
  Safari private mode throws on write, and a menu that crashes because
  storage is unavailable is unacceptable.
- Keyed by game (`aoharu:best:<gameKey>`) so future games reuse it untouched.

## Scenes (glue, manually verified)

### `MenuScene`

- Title "aoharu" near the top; one card per `games.ts` entry beneath it,
  stacked vertically.
- Each card: rounded rectangle in the entry's `accent`, game `title`,
  `tagline`, and `Best: N` from `highScore.loadBest`, re-read every time the
  scene is entered (`create()` runs on each `scene.start`, so returning from
  a game shows the new best without extra wiring).
- Tap card → `this.scene.start(entry.sceneKey)`.
- No keyboard navigation, no transitions.

### `BirdScene`

State machine: `ready → playing → gameOver`.

- **ready**: bird bobs gently at its start position (a sine on the visual
  only — `FlightState` untouched), "タップでスタート" hint. First tap:
  state → playing, and that same tap is the first flap.
- **playing**: every tap calls `flap`. Per `update(time, delta)`: `flight.step`,
  `pipes.step`, score increments via `passedPipe`, then collision — bird AABB
  vs every pipe rect, the ground, and the ceiling. Any hit → gameOver.
  Current score drawn at the top, inset from the canvas edge (safe-area rule:
  clearance lives inside the scene, not in CSS).
- **gameOver**: motion freezes (no further `step` calls). Panel shows score
  and best (`saveBest` on entry — persisting immediately, not on button
  press). Two separate buttons, deliberately distinct taps with no
  tap-anywhere fallthrough: **もう一度** (restart: reset flight/pipes/score
  states, back to ready) and **メニューへ** (`scene.start('MenuScene')`).
- All per-run state is created in `create()`/reset method, never in field
  initializers — Phaser reuses the scene instance across `scene.start` calls,
  and stale state across entries is the classic bug here.

### Visuals

Flat drawn shapes, generated once into canvas textures at scene boot (no
image assets, no loader):

- Bird: round blue body, lighter belly, small wing, white eye — drawn with
  Phaser graphics into a texture, then used as a sprite so it can rotate
  by `tiltOf`.
- Pipes: green shafts with a darker lip rectangle at the gap edge; drawn as
  one shaft texture, positioned/flipped per `rectsOf`. The drawn size must
  match `rectsOf` exactly — collision and visuals share the same geometry.
- Background: vertical sky gradient; ground: solid strip with a thin
  highlight line at GROUND_HEIGHT.
- Text (kanji included) renders via system font — no webfont.

## Error Handling

- localStorage unavailable → `highScore` returns 0 / no-ops; UI shows
  `Best: 0` and the game plays normally.
- `pipes.step` clamps gap centers; there is no configuration of tuning values
  at runtime, so no other user-reachable error paths exist.

## Testing Strategy

- **Unit (Vitest, red/green per module)**: flight gravity/flap/terminal
  velocity/tilt; pipe scrolling, deterministic spawning via injected random,
  gap clamping, culling, single-scoring; AABB including the touching-edges
  case; score; highScore including the storage-throws path (mock localStorage
  that throws).
- **Manual (pnpm dev)**: menu renders card with best score; tap starts 青鳥;
  ready→playing on first tap; flap feel; collision on pipe/ground/ceiling;
  score increments once per pipe; game over panel; restart gives a clean run;
  menu button returns; best score survives reload and shows on the menu card.
- CI gates (`pnpm test`, `pnpm build`) unchanged.

## Out of Scope

- Backend/DB score sharing and leaderboards (future direction; only the
  `highScore` seam anticipates it)
- Sound and music
- Difficulty ramp
- Scene transition animations
- Keyboard input (touch/click only)
- Pause or mid-run back-to-menu

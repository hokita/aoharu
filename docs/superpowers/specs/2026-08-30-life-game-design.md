# 人生ゲーム (Life Game) Sample — Design Spec

## Summary

Adds aoharu's second game, 人生ゲーム: a roulette-and-board run through a
lifetime of events, where landing on a square adds to or subtracts from your
money and the total at the goal is your score.

The game is **not released**. It is reachable only with `?debug=true` in the
URL, where it appears in the menu as a card badged 開発中. Without the flag the
menu is exactly what it is today.

Two things shape the design more than the gameplay does:

1. **It is the base for an online multiplayer game.** The sample runs with a
   single player and no opponents, but the state model is the multiplayer one:
   a serializable value holding a list of players, and deterministic
   transitions that a server could run instead of the client. Adding players
   later is data, not a rewrite. No networking is built here.
2. **It writes nothing online.** No Firestore reads, no `submitScore` calls,
   no `leaderboards/life` document. An unfinished game must not be able to
   touch a live board. The result screen shows a local best via the existing
   `core/highScore.ts`.

## Architecture

Follows the layer rule the repo already holds to: `src/core/` is pure
TypeScript with no Phaser imports and full unit-test coverage; `src/scenes/`
is glue that dispatches into core and draws the result.

- **`src/core/life/board.ts`** (new): the board data and its derived glyph set.
- **`src/core/life/state.ts`** (new): the state model and its transitions.
- **`src/core/debug.ts`** (new): the `?debug=true` flag parser.
- **`src/games.ts`**: `GameEntry` gains `unreleased?: boolean`; a new
  `visibleGames(games, debug)` filter; the 人生ゲーム entry.
- **`src/ui/menuLayout.ts`**: `cardHeight` learns about header-only cards.
- **`src/scenes/MenuScene.ts`**: renders `visibleGames(...)`, draws the 開発中
  badge, and omits the ranking row on unreleased cards.
- **`src/scenes/LifeScene.ts`** (new): the game.
- **`src/main.ts`**: registers `LifeScene`; extends the font-preload sample.

### Where randomness lives

Transitions are `(state, action) → state` and take **no** RNG. Randomness
enters one step earlier, when an action is minted:

```ts
const roll = rollRoulette(Math.random);   // impure, one line, in the scene
const next = reduce(state, { type: 'spin', roll });   // pure, deterministic
```

This is the split server-authoritative multiplayer needs — the server mints
the roll, every client folds the same action to the same state — and it makes
every core test a plain value comparison with no RNG stubbing.

## Core Modules (pure, TDD'd)

### `core/life/board.ts`

```ts
export interface Square {
  label: string;
  /** Change to the player's money, in 万円. 0 for squares that just pass time. */
  money: number;
}
export const BOARD: Square[];
export const START_MONEY = 100;   // 万円
export const LIFE_GLYPHS: string; // every character the board can draw
```

24 squares on one fixed path, no branches:

| # | Label | 万円 | | # | Label | 万円 |
|---|---|---|---|---|---|---|
| 0 | スタート | 0 | | 12 | 就職 | +80 |
| 1 | 入学 | -30 | | 13 | 初任給 | +50 |
| 2 | かけっこ1位 | +20 | | 14 | 引っ越し | -40 |
| 3 | おこづかい | +10 | | 15 | 昇進 | +70 |
| 4 | いたずら | -20 | | 16 | 結婚 | -80 |
| 5 | 部活入部 | -15 | | 17 | マイホーム | -120 |
| 6 | テスト満点 | +30 | | 18 | 子ども誕生 | -60 |
| 7 | 文化祭 | -10 | | 19 | 宝くじ当選 | +300 |
| 8 | アルバイト | +40 | | 20 | 転職 | +90 |
| 9 | 大学合格 | -60 | | 21 | 世界一周旅行 | -80 |
| 10 | 一人暮らし | -25 | | 22 | ひとやすみ | 0 |
| 11 | 資格取得 | +35 | | 23 | ゴール | +100 |

A 500,000-run simulation of this board (roulette 1–6, ~7.05 landings per run)
measures median final money ≈ +220万円, mean ≈ +256万円, and about 5% of runs
ending negative — with 宝くじ当選 as the jackpot and マイホーム as the crash. The
floor isn't the deltas' sum: every run lands on ゴール (+100) by construction on
top of the 100万 start, so the other ~6 landings only need to average better
than −33 to keep the run positive. Rebalancing the game is edits to this table
alone.

`LIFE_GLYPHS` is **derived** from the labels rather than hand-listed:

```ts
export const LIFE_GLYPHS = BOARD.map((s) => s.label).join('') + UI_TEXT;
```

Phaser paints text onto canvas and canvas never reflows when a webfont lands
late, so a label whose DotGothic16 subset was not preloaded renders in the
fallback font forever. Deriving the sample means editing the board can never
silently break its own glyphs.

### `core/life/state.ts`

```ts
export interface Player {
  id: string;
  name: string;
  position: number;   // index into BOARD
  money: number;      // 万円; may go negative
  goal: boolean;      // has reached the last square
}

/** What the last transition did — the scene animates from this. */
export interface TurnLog {
  player: number;     // index into players
  roll: number;
  from: number;
  to: number;
  label: string;
  money: number;      // the delta applied, not the total
}

export interface LifeState {
  players: Player[];
  turn: number;              // index of the player to act
  last: TurnLog | null;
  finished: boolean;         // every player has reached the goal
}

export type LifeAction = { type: 'spin'; roll: number };

export function createLife(names: string[]): LifeState;
export function rollRoulette(random: () => number): number;   // 1–6
export function reduce(state: LifeState, action: LifeAction): LifeState;
```

`reduce` on a spin:

1. Moves the current player forward by `roll`, clamped to the last index.
2. Applies the landed square's `money` to that player.
3. Sets `goal` if they landed on the last square.
4. Writes `last` describing the move, for the scene to animate.
5. Advances `turn` to the next player who has not reached the goal, wrapping;
   with one player that is themself, and it is the rule that makes N players
   work unchanged.
6. Sets `finished` when every player has `goal`.

A spin against a `finished` state returns the state unchanged — an action
arriving late (a double tap, or, later, a duplicate message from the network)
must not move anyone.

`LifeState` is a plain value throughout: no class instances, no Phaser
references, no functions. It serializes to a Firestore document as-is.

### `core/debug.ts`

```ts
export function isDebug(search: string): boolean;
```

True only for a `debug` parameter equal to `true`, parsed with `URLSearchParams`
so ordering and other parameters do not matter. Anything else — absent,
`debug=1`, `debug=false` — is false. Taking the query string as an argument
rather than reading `window.location` keeps it pure and testable.

### `games.ts`

```ts
export interface GameEntry {
  // ...existing fields
  icon: 'bird' | 'disc';
  /** Hidden from the menu unless ?debug=true. */
  unreleased?: boolean;
}

export function visibleGames(games: GameEntry[], debug: boolean): GameEntry[];
```

The new entry:

```ts
{
  title: '人生ゲーム',
  tagline: 'ルーレットをまわして、ゴールへ',
  sceneKey: 'Life',
  gameKey: 'life',
  accent: 0xffb347,
  icon: 'disc',
  unreleased: true,
}
```

`gameKey` is reserved now and unused — nothing reads or writes
`leaderboards/life` in this change.

### `ui/menuLayout.ts`

`cardHeight(open: boolean, rankable: boolean)`:

- not rankable → `HEADER_HEIGHT` (header only, no ranking row)
- rankable, closed → `COLLAPSED_CARD_HEIGHT`
- rankable, open → `EXPANDED_CARD_HEIGHT`

`cardTops` already takes a heights array and needs no change.

## Scenes (glue, manually verified)

### `MenuScene`

- Maps `visibleGames(GAMES, isDebug(window.location.search))`. With no flag
  the menu is byte-for-byte what it renders today.
- An unreleased card is **header-only**: no ランキング toggle row, no toggle hit
  area, no `fetchTop`. A game that cannot submit a score has no board to show,
  and an unfinished game should not spend a production read to prove it.
- Badge: a small pill in the header's top-right — accent fill at low alpha,
  accent-coloured 開発中 at 12px. Drawn only when `entry.unreleased`.
- Tapping the header starts `Life`, like any other card.

### `LifeScene`

State machine: `ready → spinning → moving → resolving → finished`. These are
**scene** phases, driving animation only; `LifeState` carries no phase, because
none of it survives a serialization boundary.

- **Board**: serpentine 4 columns × 6 rows, 88px tiles with a 10px gap (382px
  wide, centred at 420px canvas width; 578px tall). Row 0 runs left to right,
  row 1 right to left, and so on. Each tile draws its label (12px, wrapped —
  the longest is six characters) and its money delta beneath, tinted green for
  a gain and red for a loss. The full board fits on screen; nothing scrolls.
- **HUD**: 所持金 at the top, inset from the canvas edge — safe-area clearance
  lives in the scene, not in CSS.
- **Token**: a filled circle in the entry's accent colour.
- **Players**: `createLife(['あなた'])` — a one-element list. The name is not
  drawn anywhere in the solo HUD; it exists because the model is the
  multiplayer one and a player without a name would be a special case to
  unpick later.
- **Turn**: tapping ルーレット cycles a number fast and eases onto the roll
  (~700ms), then the token hops square by square, ~120ms per hop. On landing,
  the square's label and delta pop up and the 所持金 readout counts to its new
  value. The button is disabled for the whole sequence and re-enabled after.
- **Goal**: a result panel — ゴール！, 所持金, and ベスト from
  `saveBest('Life', money)` — with もう一度 and メニューへ, mirroring
  `BirdScene`'s game-over panel.
- Interactive children are toggled with `setInteractive()` /
  `disableInteractive()` alongside visibility, never visibility alone: a hidden
  Phaser container's children still land in the pointer hit-test, which is what
  `BirdScene.setGameOverUiActive` exists to work around.
- All per-run state is built in `create()` or a reset method, never in field
  initializers — Phaser reuses the scene instance across `scene.start`.

### `main.ts`

Scene array becomes `[MenuScene, BirdScene, LifeScene]`. `LifeScene` is
registered unconditionally: without a visible card there is no way to reach it,
so there is nothing to gate. The font-preload sample gains the menu strings for
the new entry (title, tagline, 開発中) unconditionally, and `LIFE_GLYPHS` only
when `?debug=true`, to avoid spending production visitors' font budget on a
game they cannot reach.

## Error Handling

- localStorage unavailable → `highScore` already returns 0 and no-ops; the
  result panel shows ベスト: 0 and the game plays normally.
- `loadBest` floors at 0, so a run finishing in the red shows ベスト: 0 rather
  than a negative best. Accepted: the board is tuned to usually end positive,
  and a real best-of-negatives display is not worth a change to the shared
  persistence module for an unreleased game.
- A malformed or absent `?debug` value is simply false — no error path.
- No network calls, so no network failures.

## Testing Strategy

**Unit (Vitest, red/green per module):**

- `board`: 24 squares; index 0 is スタート and the last is ゴール; every label
  non-empty; `LIFE_GLYPHS` contains every character of every label.
- `reduce`: moves by the roll; clamps at the last square and sets `goal`;
  applies the landed square's money to the acting player and no one else;
  writes a `last` matching the move; a spin on a finished state is a no-op.
- `reduce` turn rotation **with two players** — the sample ships with one, so
  this is the test that keeps the multiplayer shape honest: turn alternates,
  and a player who has reached the goal is skipped.
- `rollRoulette`: 1 at rng 0, 6 just under 1, never outside 1–6.
- `isDebug`: true for `?debug=true` and `?a=1&debug=true`; false for absent,
  `?debug=1`, `?debug=false`, `?debug`.
- `visibleGames`: hides unreleased entries without the flag, shows them with
  it, and preserves order either way.
- `cardHeight`: header-only for a non-rankable card, unchanged for the rest.

**Manual (`pnpm dev`):**

- `/` shows only 青鳥, unchanged.
- `/?debug=true` shows both cards; the 人生ゲーム card is badged 開発中 and has
  no ランキング row; 青鳥's ranking still opens and fetches.
- Tapping the 人生ゲーム card starts the game; roulette spins; the token walks
  the right number of squares; money changes match the landed square.
- Double-tapping ルーレット mid-animation does not double-move.
- Reaching ゴール shows the result panel; もう一度 gives a clean run;
  メニューへ returns; the best survives a reload.
- Every label renders in DotGothic16, not the fallback font.

CI gates (`pnpm test`, `pnpm build`) unchanged.

## Out of Scope

- Networking of any kind: rooms, turn sync, reconnects, matchmaking. The state
  model anticipates them; nothing here implements them.
- CPU opponents.
- Branching paths, career/salary systems, stocks, insurance — the real board
  game's depth.
- The online leaderboard for this game (no reads, no writes, no `life` doc).
- Sound and music.
- Releasing the game: removing `unreleased` is a later, deliberate change.

# 青鳥 + Game-Select Menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hello-world page with a game-select menu and 青鳥, a Flappy-Bird-like one-tap game with a persisted best score.

**Architecture:** Pure game logic (flight physics, pipes, collision, scoring, high-score storage) lives in `src/core/` as Phaser-free TypeScript modules built red/green with Vitest. Phaser scenes (`MenuScene`, `BirdScene`) are thin glue that feed `delta` into core functions and draw the results; they are verified manually. Phaser's scene system is the router — `MenuScene` first in the scene array, games launched via `this.scene.start(key)` from a static registry in `src/games.ts`.

**Tech Stack:** TypeScript (strict), Phaser 3, Vitest, Vite, pnpm.

**Spec:** `docs/superpowers/specs/2026-08-29-bird-game-menu-design.md`

## Global Constraints

- Canvas is 430×932 (`WIDTH`/`HEIGHT` from `src/gameConfig.ts`); all layout derives from these, never hardcoded 430/932.
- `src/core/` files must not import Phaser.
- UI copy is Japanese: game title `青鳥`, hint `タップでスタート`, restart `もう一度`, menu `メニューへ`, score labels `スコア` / `ベスト`.
- localStorage access must never throw out of `core/highScore.ts` (Safari private mode throws on write).
- Run all commands from the repo root. Test with `pnpm test`, build with `pnpm run build`.
- Scene keys: menu is `'Menu'`, bird game is `'Bird'`. High-score storage key prefix: `aoharu:best:`.
- Commit after each green cycle; commit messages end with `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

---

### Task 1: Tuning constants and AABB collision

**Files:**
- Create: `src/core/tuning.ts`
- Create: `src/core/collision.ts`
- Test: `src/__tests__/collision.test.ts`

**Interfaces:**
- Consumes: `WIDTH`, `HEIGHT` from `src/gameConfig.ts`.
- Produces: every constant in `tuning.ts` below (later tasks import these exact names); `Rect` type `{ x, y, width, height }` (top-left origin) and `intersects(a: Rect, b: Rect): boolean`.

- [ ] **Step 1: Write the failing test**

```ts
// src/__tests__/collision.test.ts
import { describe, expect, it } from 'vitest';

import { intersects, type Rect } from '../core/collision';

const rect = (x: number, y: number, width: number, height: number): Rect => ({
  x,
  y,
  width,
  height,
});

describe('intersects', () => {
  it('detects overlap', () => {
    expect(intersects(rect(0, 0, 10, 10), rect(5, 5, 10, 10))).toBe(true);
  });

  it('rejects separation', () => {
    expect(intersects(rect(0, 0, 10, 10), rect(20, 0, 10, 10))).toBe(false);
  });

  it('does not count touching edges as overlap', () => {
    expect(intersects(rect(0, 0, 10, 10), rect(10, 0, 10, 10))).toBe(false);
    expect(intersects(rect(0, 0, 10, 10), rect(0, 10, 10, 10))).toBe(false);
  });

  it('detects containment', () => {
    expect(intersects(rect(0, 0, 100, 100), rect(40, 40, 10, 10))).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test`
Expected: FAIL — `Failed to load url ../core/collision`

- [ ] **Step 3: Write the implementation (collision + tuning together; tuning has no logic to test)**

```ts
// src/core/collision.ts
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** AABB overlap. Touching edges do not count. */
export function intersects(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}
```

```ts
// src/core/tuning.ts
// Every feel-defining number for 青鳥 in one place. Tuning the game is
// edits to this file only.
import { HEIGHT } from '../gameConfig';

/** Downward acceleration, px/s². */
export const GRAVITY = 2400;
/** Vertical velocity set (not added) by a flap, px/s. Negative = up. */
export const FLAP_VY = -700;
/** Terminal fall speed, px/s. */
export const MAX_FALL_VY = 1100;

/** Leftward pipe scroll speed, px/s. */
export const PIPE_SPEED = 180;
/** Vertical opening between a pipe pair's shafts, px. */
export const PIPE_GAP = 230;
/** Horizontal distance between consecutive pipe spawns, px. */
export const PIPE_SPACING = 260;
export const PIPE_WIDTH = 80;

/** Bird collision box and fixed x position. */
export const BIRD_WIDTH = 44;
export const BIRD_HEIGHT = 34;
export const BIRD_X = 120;
export const BIRD_START_Y = 360;

export const GROUND_HEIGHT = 90;
/** Top of the ground strip — the bottom of the playfield. */
export const PLAY_BOTTOM = HEIGHT - GROUND_HEIGHT;

/** A gap center never comes closer than this to the ceiling or ground. */
export const GAP_EDGE_MARGIN = 40;
export const GAP_MIN_CENTER = GAP_EDGE_MARGIN + PIPE_GAP / 2;
export const GAP_MAX_CENTER = PLAY_BOTTOM - GAP_EDGE_MARGIN - PIPE_GAP / 2;

/** Visual tilt range, radians: nose-up right after a flap → nose-down at terminal fall. */
export const TILT_UP = -0.35;
export const TILT_DOWN = 1.2;
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS (collision tests green, existing `gameConfig.test.ts` still green)

- [ ] **Step 5: Commit**

```bash
git add src/core/tuning.ts src/core/collision.ts src/__tests__/collision.test.ts
git commit -m "青鳥: tuning constants and AABB collision

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Flight physics

**Files:**
- Create: `src/core/flight.ts`
- Test: `src/__tests__/flight.test.ts`

**Interfaces:**
- Consumes: `GRAVITY`, `FLAP_VY`, `MAX_FALL_VY`, `TILT_UP`, `TILT_DOWN` from `src/core/tuning.ts`.
- Produces: `FlightState` `{ y: number; vy: number }`; `createFlight(y: number): FlightState`; `step(state: FlightState, dtMs: number): FlightState`; `flap(state: FlightState): FlightState`; `tiltOf(state: FlightState): number`.

- [ ] **Step 1: Write the failing test**

```ts
// src/__tests__/flight.test.ts
import { describe, expect, it } from 'vitest';

import { createFlight, flap, step, tiltOf } from '../core/flight';
import { FLAP_VY, GRAVITY, MAX_FALL_VY, TILT_DOWN, TILT_UP } from '../core/tuning';

describe('flight', () => {
  it('starts at the given y with no velocity', () => {
    expect(createFlight(360)).toEqual({ y: 360, vy: 0 });
  });

  it('accelerates downward under gravity', () => {
    const s = step(createFlight(360), 100); // 0.1s
    expect(s.vy).toBeCloseTo(GRAVITY * 0.1);
    expect(s.y).toBeGreaterThan(360);
  });

  it('does not mutate the input state', () => {
    const before = createFlight(360);
    step(before, 100);
    expect(before).toEqual({ y: 360, vy: 0 });
  });

  it('clamps fall speed to terminal velocity', () => {
    let s = createFlight(360);
    for (let i = 0; i < 50; i++) s = step(s, 100);
    expect(s.vy).toBe(MAX_FALL_VY);
  });

  it('flap sets velocity rather than adding to it', () => {
    const once = flap(createFlight(360));
    const twice = flap(once);
    expect(once.vy).toBe(FLAP_VY);
    expect(twice.vy).toBe(FLAP_VY); // repeated taps must not stack into a launch
  });

  it('tilts nose-up right after a flap and nose-down at terminal fall', () => {
    expect(tiltOf({ y: 0, vy: FLAP_VY })).toBeCloseTo(TILT_UP);
    expect(tiltOf({ y: 0, vy: MAX_FALL_VY })).toBeCloseTo(TILT_DOWN);
  });

  it('clamps tilt for velocities outside the flap→terminal range', () => {
    expect(tiltOf({ y: 0, vy: FLAP_VY * 2 })).toBeCloseTo(TILT_UP);
    expect(tiltOf({ y: 0, vy: MAX_FALL_VY * 2 })).toBeCloseTo(TILT_DOWN);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test`
Expected: FAIL — `Failed to load url ../core/flight`

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/flight.ts
import { FLAP_VY, GRAVITY, MAX_FALL_VY, TILT_DOWN, TILT_UP } from './tuning';

export interface FlightState {
  y: number;
  vy: number;
}

export function createFlight(y: number): FlightState {
  return { y, vy: 0 };
}

export function step(state: FlightState, dtMs: number): FlightState {
  const dt = dtMs / 1000;
  const vy = Math.min(state.vy + GRAVITY * dt, MAX_FALL_VY);
  return { y: state.y + vy * dt, vy };
}

/** A set, not an add — repeated taps must not stack into a launch. */
export function flap(state: FlightState): FlightState {
  return { y: state.y, vy: FLAP_VY };
}

/** Visual rotation: nose-up right after a flap, tipping toward nose-down as fall speed grows. */
export function tiltOf(state: FlightState): number {
  const t = (state.vy - FLAP_VY) / (MAX_FALL_VY - FLAP_VY);
  const clamped = Math.min(Math.max(t, 0), 1);
  return TILT_UP + clamped * (TILT_DOWN - TILT_UP);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/flight.ts src/__tests__/flight.test.ts
git commit -m "青鳥: flight physics — gravity, flap impulse, terminal fall, tilt

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: Pipe field

**Files:**
- Create: `src/core/pipes.ts`
- Test: `src/__tests__/pipes.test.ts`

**Interfaces:**
- Consumes: `Rect` from `src/core/collision.ts`; `PIPE_SPEED`, `PIPE_SPACING`, `PIPE_WIDTH`, `PIPE_GAP`, `GAP_MIN_CENTER`, `GAP_MAX_CENTER`, `PLAY_BOTTOM` from `src/core/tuning.ts`; `WIDTH` from `src/gameConfig.ts`.
- Produces: `Pipe` `{ x: number; gapCenterY: number; scored: boolean }`; `PipesState` `{ pipes: Pipe[]; distanceSinceSpawn: number }`; `createPipes(): PipesState`; `step(state: PipesState, dtMs: number, random: () => number): PipesState`; `rectsOf(pipe: Pipe): [Rect, Rect]`; `passedPipe(state: PipesState, birdX: number): { state: PipesState; passed: number }`.

- [ ] **Step 1: Write the failing test**

```ts
// src/__tests__/pipes.test.ts
import { describe, expect, it } from 'vitest';

import { createPipes, passedPipe, rectsOf, step } from '../core/pipes';
import {
  GAP_MAX_CENTER,
  GAP_MIN_CENTER,
  PIPE_GAP,
  PIPE_SPACING,
  PIPE_SPEED,
  PIPE_WIDTH,
  PLAY_BOTTOM,
} from '../core/tuning';
import { WIDTH } from '../gameConfig';

/** ms of scrolling needed to cover the given distance in px. */
const msFor = (px: number) => (px / PIPE_SPEED) * 1000;

describe('pipes', () => {
  it('starts empty', () => {
    expect(createPipes()).toEqual({ pipes: [], distanceSinceSpawn: 0 });
  });

  it('spawns a pipe at the right edge after PIPE_SPACING px of scroll', () => {
    const s = step(createPipes(), msFor(PIPE_SPACING), () => 0.5);
    expect(s.pipes).toHaveLength(1);
    expect(s.pipes[0].x).toBeCloseTo(WIDTH);
    expect(s.pipes[0].scored).toBe(false);
  });

  it('does not spawn before PIPE_SPACING px', () => {
    const s = step(createPipes(), msFor(PIPE_SPACING / 2), () => 0.5);
    expect(s.pipes).toHaveLength(0);
  });

  it('scrolls existing pipes left', () => {
    const one = step(createPipes(), msFor(PIPE_SPACING), () => 0.5);
    const later = step(one, msFor(50), () => 0.5);
    expect(later.pipes[0].x).toBeCloseTo(WIDTH - 50);
  });

  it('clamps the gap center away from ceiling and ground', () => {
    const low = step(createPipes(), msFor(PIPE_SPACING), () => 0);
    const high = step(createPipes(), msFor(PIPE_SPACING), () => 1);
    expect(low.pipes[0].gapCenterY).toBeCloseTo(GAP_MIN_CENTER);
    expect(high.pipes[0].gapCenterY).toBeCloseTo(GAP_MAX_CENTER);
  });

  it('culls pipes fully past the left edge', () => {
    let s = step(createPipes(), msFor(PIPE_SPACING), () => 0.5);
    s = step(s, msFor(WIDTH + PIPE_WIDTH + 1), () => 0.5);
    expect(s.pipes.every((p) => p.x + PIPE_WIDTH > 0)).toBe(true);
  });

  it('does not mutate the input state', () => {
    const before = createPipes();
    step(before, msFor(PIPE_SPACING), () => 0.5);
    expect(before).toEqual({ pipes: [], distanceSinceSpawn: 0 });
  });

  it('derives both shaft rects from the gap', () => {
    const pipe = { x: 200, gapCenterY: 400, scored: false };
    const [top, bottom] = rectsOf(pipe);
    expect(top).toEqual({ x: 200, y: 0, width: PIPE_WIDTH, height: 400 - PIPE_GAP / 2 });
    expect(bottom.x).toBe(200);
    expect(bottom.y).toBe(400 + PIPE_GAP / 2);
    expect(bottom.height).toBeCloseTo(PLAY_BOTTOM - (400 + PIPE_GAP / 2));
  });

  it('scores a pipe exactly once when its trailing edge passes the bird', () => {
    const behind = { x: 100 - PIPE_WIDTH - 1, gapCenterY: 400, scored: false };
    const ahead = { x: 300, gapCenterY: 400, scored: false };
    const s = { pipes: [behind, ahead], distanceSinceSpawn: 0 };

    const first = passedPipe(s, 100);
    expect(first.passed).toBe(1);
    const second = passedPipe(first.state, 100);
    expect(second.passed).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test`
Expected: FAIL — `Failed to load url ../core/pipes`

- [ ] **Step 3: Write minimal implementation**

```ts
// src/core/pipes.ts
import type { Rect } from './collision';
import {
  GAP_MAX_CENTER,
  GAP_MIN_CENTER,
  PIPE_GAP,
  PIPE_SPACING,
  PIPE_SPEED,
  PIPE_WIDTH,
  PLAY_BOTTOM,
} from './tuning';
import { WIDTH } from '../gameConfig';

export interface Pipe {
  x: number;
  gapCenterY: number;
  scored: boolean;
}

export interface PipesState {
  pipes: Pipe[];
  distanceSinceSpawn: number;
}

export function createPipes(): PipesState {
  return { pipes: [], distanceSinceSpawn: 0 };
}

/** Scroll left, spawn every PIPE_SPACING px, cull off-screen. `random` is injected for determinism. */
export function step(state: PipesState, dtMs: number, random: () => number): PipesState {
  const dx = PIPE_SPEED * (dtMs / 1000);
  const pipes = state.pipes
    .map((p) => ({ ...p, x: p.x - dx }))
    .filter((p) => p.x + PIPE_WIDTH > 0);

  let distance = state.distanceSinceSpawn + dx;
  while (distance >= PIPE_SPACING) {
    distance -= PIPE_SPACING;
    pipes.push({
      x: WIDTH,
      gapCenterY: GAP_MIN_CENTER + random() * (GAP_MAX_CENTER - GAP_MIN_CENTER),
      scored: false,
    });
  }
  return { pipes, distanceSinceSpawn: distance };
}

/** The pipe's two solid shafts — the single geometry used by both collision and drawing. */
export function rectsOf(pipe: Pipe): [Rect, Rect] {
  const gapTop = pipe.gapCenterY - PIPE_GAP / 2;
  const gapBottom = pipe.gapCenterY + PIPE_GAP / 2;
  return [
    { x: pipe.x, y: 0, width: PIPE_WIDTH, height: gapTop },
    { x: pipe.x, y: gapBottom, width: PIPE_WIDTH, height: PLAY_BOTTOM - gapBottom },
  ];
}

/** Marks pipes whose trailing edge is behind the bird as scored; each scores once. */
export function passedPipe(
  state: PipesState,
  birdX: number,
): { state: PipesState; passed: number } {
  let passed = 0;
  const pipes = state.pipes.map((p) => {
    if (!p.scored && p.x + PIPE_WIDTH < birdX) {
      passed += 1;
      return { ...p, scored: true };
    }
    return p;
  });
  return { state: { pipes, distanceSinceSpawn: state.distanceSinceSpawn }, passed };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/pipes.ts src/__tests__/pipes.test.ts
git commit -m "青鳥: pipe field — deterministic spawning, scrolling, culling, single-scoring

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: Score and high-score persistence

**Files:**
- Create: `src/core/score.ts`
- Create: `src/core/highScore.ts`
- Test: `src/__tests__/score.test.ts`
- Test: `src/__tests__/highScore.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `ScoreState` `{ value: number }`; `createScore(): ScoreState`; `increment(state: ScoreState, n: number): ScoreState`; `loadBest(gameKey: string): number`; `saveBest(gameKey: string, score: number): number`.

- [ ] **Step 1: Write the failing tests**

```ts
// src/__tests__/score.test.ts
import { describe, expect, it } from 'vitest';

import { createScore, increment } from '../core/score';

describe('score', () => {
  it('starts at zero', () => {
    expect(createScore()).toEqual({ value: 0 });
  });

  it('increments by n without mutating', () => {
    const s = createScore();
    expect(increment(s, 2)).toEqual({ value: 2 });
    expect(s).toEqual({ value: 0 });
  });
});
```

```ts
// src/__tests__/highScore.test.ts
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadBest, saveBest } from '../core/highScore';

function stubStorage(store: Record<string, string>) {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
  });
}

function stubThrowingStorage() {
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('denied');
    },
    setItem: () => {
      throw new Error('denied'); // Safari private mode throws on write
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('highScore', () => {
  it('returns 0 when nothing is stored', () => {
    stubStorage({});
    expect(loadBest('Bird')).toBe(0);
  });

  it('round-trips a best score under the aoharu key', () => {
    const store: Record<string, string> = {};
    stubStorage(store);
    expect(saveBest('Bird', 7)).toBe(7);
    expect(store['aoharu:best:Bird']).toBe('7');
    expect(loadBest('Bird')).toBe(7);
  });

  it('keeps the higher score', () => {
    stubStorage({ 'aoharu:best:Bird': '10' });
    expect(saveBest('Bird', 4)).toBe(10);
    expect(loadBest('Bird')).toBe(10);
  });

  it('returns 0 for garbage stored values', () => {
    stubStorage({ 'aoharu:best:Bird': 'not-a-number' });
    expect(loadBest('Bird')).toBe(0);
  });

  it('never throws when storage is unavailable', () => {
    stubThrowingStorage();
    expect(loadBest('Bird')).toBe(0);
    expect(saveBest('Bird', 5)).toBe(5); // best-effort: reports the run's score
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL — `Failed to load url ../core/score` and `../core/highScore`

- [ ] **Step 3: Write minimal implementations**

```ts
// src/core/score.ts
export interface ScoreState {
  value: number;
}

export function createScore(): ScoreState {
  return { value: 0 };
}

export function increment(state: ScoreState, n: number): ScoreState {
  return { value: state.value + n };
}
```

```ts
// src/core/highScore.ts
// The persistence seam: the future DB-backed shared leaderboard replaces
// only this file. localStorage may be missing or throwing (Safari private
// mode throws on write), so every touch is guarded.

const keyFor = (gameKey: string) => `aoharu:best:${gameKey}`;

export function loadBest(gameKey: string): number {
  try {
    const raw = localStorage.getItem(keyFor(gameKey));
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

/** Persists `score` if it beats the stored best; returns the resulting best. */
export function saveBest(gameKey: string, score: number): number {
  const best = Math.max(loadBest(gameKey), score);
  try {
    localStorage.setItem(keyFor(gameKey), String(best));
  } catch {
    // Storage unavailable: the returned best is still right for this session.
  }
  return best;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/core/score.ts src/core/highScore.ts src/__tests__/score.test.ts src/__tests__/highScore.test.ts
git commit -m "青鳥: run score and guarded localStorage best-score seam

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: Game registry, MenuScene, and rewiring the entry point

**Files:**
- Create: `src/games.ts`
- Create: `src/scenes/MenuScene.ts`
- Modify: `src/main.ts` (replace scene list)
- Delete: `src/HelloScene.ts`, `src/greeting.ts`, `src/__tests__/greeting.test.ts`

**Interfaces:**
- Consumes: `loadBest(gameKey)` from `src/core/highScore.ts`; `WIDTH` from `src/gameConfig.ts`.
- Produces: `GameEntry` `{ title: string; tagline: string; sceneKey: string; accent: number }`; `GAMES: GameEntry[]`; scene class `MenuScene` registered under key `'Menu'`. Task 6 registers `'Bird'` — until then the menu card starts a scene that does not exist yet, which logs a Phaser warning on tap; that is expected and resolved by Task 6.

- [ ] **Step 1: Write the registry**

```ts
// src/games.ts
export interface GameEntry {
  title: string;
  /** One-line pitch shown under the title on the menu card. */
  tagline: string;
  sceneKey: string;
  /** Card highlight colour. */
  accent: number;
}

export const GAMES: GameEntry[] = [
  {
    title: '青鳥',
    tagline: 'タップで羽ばたいて土管をくぐろう',
    sceneKey: 'Bird',
    accent: 0x4da6ff,
  },
];
```

- [ ] **Step 2: Write MenuScene**

```ts
// src/scenes/MenuScene.ts
import Phaser from 'phaser';

import { loadBest } from '../core/highScore';
import { GAMES } from '../games';
import { WIDTH } from '../gameConfig';

const CARD_WIDTH = WIDTH - 60;
const CARD_HEIGHT = 120;
const CARD_TOP = 260;
const CARD_SPACING = 24;

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  // No state is kept on the instance: create() runs on every scene.start,
  // so best scores re-read fresh each time the menu is entered.
  create(): void {
    this.add
      .text(WIDTH / 2, 140, 'aoharu', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '56px',
        color: '#e8f4ff',
      })
      .setOrigin(0.5);

    GAMES.forEach((entry, i) => {
      const cx = WIDTH / 2;
      const cy = CARD_TOP + i * (CARD_HEIGHT + CARD_SPACING) + CARD_HEIGHT / 2;

      this.add
        .rectangle(cx, cy, CARD_WIDTH, CARD_HEIGHT, entry.accent, 0.18)
        .setStrokeStyle(2, entry.accent)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.scene.start(entry.sceneKey));

      this.add
        .text(cx - CARD_WIDTH / 2 + 24, cy - 30, entry.title, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '32px',
          color: '#e8f4ff',
        })
        .setOrigin(0, 0.5);

      this.add
        .text(cx - CARD_WIDTH / 2 + 24, cy + 8, entry.tagline, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '16px',
          color: '#9fb4d8',
        })
        .setOrigin(0, 0.5);

      this.add
        .text(cx - CARD_WIDTH / 2 + 24, cy + 36, `ベスト: ${loadBest(entry.sceneKey)}`, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '16px',
          color: '#ffd166',
        })
        .setOrigin(0, 0.5);
    });
  }
}
```

- [ ] **Step 3: Rewire main.ts and delete hello world**

Replace the full contents of `src/main.ts` with:

```ts
// src/main.ts
import Phaser from 'phaser';

import { HEIGHT, WIDTH } from './gameConfig';
import { MenuScene } from './scenes/MenuScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#05070f',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [MenuScene],
});
```

Then delete the hello-world files:

```bash
git rm src/HelloScene.ts src/greeting.ts src/__tests__/greeting.test.ts
```

- [ ] **Step 4: Verify tests and build**

Run: `pnpm test` — Expected: PASS (greeting test is gone; core tests green)
Run: `pnpm run build` — Expected: `tsc --noEmit` clean, Vite build succeeds

- [ ] **Step 5: Manual check**

Run: `pnpm dev`, open the page. Expected: "aoharu" title with one card reading 青鳥 / tagline / `ベスト: 0`. Tapping the card logs a Phaser "Scene not found" style warning in the console — expected until Task 6.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Menu: registry-driven game-select screen replaces hello world

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: BirdScene — the 青鳥 game

**Files:**
- Create: `src/scenes/BirdScene.ts`
- Modify: `src/main.ts` (add `BirdScene` to the scene array)

**Interfaces:**
- Consumes: everything produced by Tasks 1–5, exact names as declared there. Registered under scene key `'Bird'` (must match `games.ts`); returns to the menu with `this.scene.start('Menu')`.
- Produces: nothing consumed later.

**Design notes for the implementer:**
- All per-run state (`flight`, `pipesState`, `scoreState`, `phase`) is (re)assigned in `create()`/`resetRun()`, never in field initializers — Phaser reuses the scene instance across `scene.start` calls, and field initializers run only once.
- The bird is a generated texture on a sprite (it must rotate via `tiltOf`). Pipes are redrawn each frame into a single `Graphics` object straight from `rectsOf`, so collision and visuals share geometry by construction.
- No tap-anywhere restart on the game-over screen: only the two buttons act.

- [ ] **Step 1: Write BirdScene**

```ts
// src/scenes/BirdScene.ts
import Phaser from 'phaser';

import { intersects, type Rect } from '../core/collision';
import { createFlight, flap, step as flightStep, tiltOf, type FlightState } from '../core/flight';
import { loadBest, saveBest } from '../core/highScore';
import {
  createPipes,
  passedPipe,
  rectsOf,
  step as pipesStep,
  type PipesState,
} from '../core/pipes';
import { createScore, increment, type ScoreState } from '../core/score';
import {
  BIRD_HEIGHT,
  BIRD_START_Y,
  BIRD_WIDTH,
  BIRD_X,
  GROUND_HEIGHT,
  PLAY_BOTTOM,
} from '../core/tuning';
import { HEIGHT, WIDTH } from '../gameConfig';

type Phase = 'ready' | 'playing' | 'gameOver';

const TEXT_STYLE = { fontFamily: 'system-ui, sans-serif', color: '#e8f4ff' };

export class BirdScene extends Phaser.Scene {
  private phase: Phase = 'ready';
  private flight: FlightState = createFlight(BIRD_START_Y);
  private pipesState: PipesState = createPipes();
  private scoreState: ScoreState = createScore();

  private bird!: Phaser.GameObjects.Sprite;
  private pipesGfx!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private gameOverUi!: Phaser.GameObjects.Container;
  private finalScoreText!: Phaser.GameObjects.Text;

  constructor() {
    super('Bird');
  }

  create(): void {
    this.drawBackground();
    this.makeBirdTexture();

    this.pipesGfx = this.add.graphics();
    this.bird = this.add.sprite(BIRD_X, BIRD_START_Y, 'bird');
    this.drawGround();

    this.scoreText = this.add
      .text(WIDTH / 2, 70, '0', { ...TEXT_STYLE, fontSize: '48px' })
      .setOrigin(0.5)
      .setDepth(10);

    this.hint = this.add
      .text(WIDTH / 2, HEIGHT / 2 + 90, 'タップでスタート', { ...TEXT_STYLE, fontSize: '28px' })
      .setOrigin(0.5)
      .setDepth(10);

    this.buildGameOverUi();

    this.input.on('pointerdown', () => {
      if (this.phase === 'ready') {
        this.phase = 'playing';
        this.flight = flap(this.flight);
        this.hint.setVisible(false);
      } else if (this.phase === 'playing') {
        this.flight = flap(this.flight);
      }
      // gameOver: only the two buttons act — no tap-anywhere restart.
    });

    this.resetRun();
  }

  update(time: number, delta: number): void {
    if (this.phase === 'ready') {
      // Bob on the visual only; FlightState stays untouched until the first tap.
      this.bird.setY(BIRD_START_Y + Math.sin(time / 300) * 8).setRotation(0);
      return;
    }
    if (this.phase !== 'playing') return;

    this.flight = flightStep(this.flight, delta);
    this.pipesState = pipesStep(this.pipesState, delta, Math.random);

    const scored = passedPipe(this.pipesState, BIRD_X);
    this.pipesState = scored.state;
    if (scored.passed > 0) {
      this.scoreState = increment(this.scoreState, scored.passed);
      this.scoreText.setText(String(this.scoreState.value));
    }

    this.bird.setY(this.flight.y).setRotation(tiltOf(this.flight));
    this.drawPipes();

    if (this.hitSomething()) this.enterGameOver();
  }

  private birdRect(): Rect {
    return {
      x: BIRD_X - BIRD_WIDTH / 2,
      y: this.flight.y - BIRD_HEIGHT / 2,
      width: BIRD_WIDTH,
      height: BIRD_HEIGHT,
    };
  }

  private hitSomething(): boolean {
    const bird = this.birdRect();
    if (bird.y < 0 || bird.y + bird.height > PLAY_BOTTOM) return true;
    return this.pipesState.pipes.some((p) => rectsOf(p).some((r) => intersects(bird, r)));
  }

  private enterGameOver(): void {
    this.phase = 'gameOver';
    const best = saveBest('Bird', this.scoreState.value); // persist immediately, not on button press
    this.finalScoreText.setText(`スコア: ${this.scoreState.value}\nベスト: ${best}`);
    this.gameOverUi.setVisible(true);
  }

  private resetRun(): void {
    this.phase = 'ready';
    this.flight = createFlight(BIRD_START_Y);
    this.pipesState = createPipes();
    this.scoreState = createScore();
    this.scoreText.setText('0');
    this.hint.setVisible(true);
    this.gameOverUi.setVisible(false);
    this.bird.setPosition(BIRD_X, BIRD_START_Y).setRotation(0);
    this.drawPipes();
  }

  private drawPipes(): void {
    const g = this.pipesGfx;
    g.clear();
    for (const pipe of this.pipesState.pipes) {
      for (const r of rectsOf(pipe)) {
        g.fillStyle(0x2e9e4f);
        g.fillRect(r.x, r.y, r.width, r.height);
        // Darker lip at the gap edge; the shaft rect itself is the collision truth.
        g.fillStyle(0x1f7a3a);
        const lipY = r.y === 0 ? r.height - 14 : r.y;
        g.fillRect(r.x - 4, lipY, r.width + 8, 14);
      }
    }
  }

  private drawBackground(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x8ed0ff, 0x8ed0ff, 0xd9f0ff, 0xd9f0ff, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);
  }

  private drawGround(): void {
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(0xc8a45a);
    g.fillRect(0, PLAY_BOTTOM, WIDTH, GROUND_HEIGHT);
    g.fillStyle(0x7bb661);
    g.fillRect(0, PLAY_BOTTOM, WIDTH, 10);
  }

  private makeBirdTexture(): void {
    if (this.textures.exists('bird')) return;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    // Body
    g.fillStyle(0x4da6ff);
    g.fillEllipse(BIRD_WIDTH / 2, BIRD_HEIGHT / 2, BIRD_WIDTH, BIRD_HEIGHT);
    // Belly
    g.fillStyle(0xbfe3ff);
    g.fillEllipse(BIRD_WIDTH / 2 - 4, BIRD_HEIGHT / 2 + 7, BIRD_WIDTH * 0.6, BIRD_HEIGHT * 0.45);
    // Wing
    g.fillStyle(0x2f7fd6);
    g.fillEllipse(BIRD_WIDTH / 2 - 8, BIRD_HEIGHT / 2, 18, 12);
    // Eye
    g.fillStyle(0xffffff);
    g.fillCircle(BIRD_WIDTH - 13, 12, 7);
    g.fillStyle(0x1b2440);
    g.fillCircle(BIRD_WIDTH - 11, 12, 3);
    // Beak
    g.fillStyle(0xffb347);
    g.fillTriangle(BIRD_WIDTH - 4, 14, BIRD_WIDTH + 6, 18, BIRD_WIDTH - 4, 22);
    g.generateTexture('bird', BIRD_WIDTH + 8, BIRD_HEIGHT);
    g.destroy();
  }

  private buildGameOverUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2 - 60;

    const panel = this.add.rectangle(cx, cy, WIDTH - 80, 320, 0x0b1226, 0.92);
    panel.setStrokeStyle(2, 0x4da6ff);

    const title = this.add
      .text(cx, cy - 110, 'ゲームオーバー', { ...TEXT_STYLE, fontSize: '34px' })
      .setOrigin(0.5);

    this.finalScoreText = this.add
      .text(cx, cy - 30, '', { ...TEXT_STYLE, fontSize: '26px', align: 'center' })
      .setOrigin(0.5);

    const retry = this.add
      .rectangle(cx, cy + 70, 220, 56, 0x4da6ff)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.resetRun());
    const retryLabel = this.add
      .text(cx, cy + 70, 'もう一度', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    const toMenu = this.add
      .rectangle(cx, cy + 140, 220, 56, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.scene.start('Menu'));
    const toMenuLabel = this.add
      .text(cx, cy + 140, 'メニューへ', { ...TEXT_STYLE, fontSize: '24px' })
      .setOrigin(0.5);

    this.gameOverUi = this.add
      .container(0, 0, [panel, title, this.finalScoreText, retry, retryLabel, toMenu, toMenuLabel])
      .setDepth(20)
      .setVisible(false);
  }
}
```

- [ ] **Step 2: Register the scene**

In `src/main.ts`, add the import and extend the scene array:

```ts
import { BirdScene } from './scenes/BirdScene';
// ...
scene: [MenuScene, BirdScene],
```

- [ ] **Step 3: Verify tests and build**

Run: `pnpm test` — Expected: PASS (no new unit tests; scene is glue)
Run: `pnpm run build` — Expected: clean. Fix any `noUnusedLocals` errors by removing unused imports.

- [ ] **Step 4: Manual check (pnpm dev)**

- Menu shows 青鳥 card; tap starts the game in `ready` (bird bobbing, タップでスタート).
- First tap starts play and flaps; each tap flaps; repeated taps don't stack.
- Pipes scroll in from the right after a beat, gaps vary, score ticks once per pipe.
- Hitting a pipe, ground, or ceiling freezes motion and shows the panel with スコア/ベスト.
- もう一度 gives a clean `ready` run (score 0, no leftover pipes). メニューへ returns; card shows the new ベスト. Reload the page: ベスト survives.

- [ ] **Step 5: Commit**

```bash
git add src/scenes/BirdScene.ts src/main.ts
git commit -m "青鳥: the bird game — ready/playing/gameOver over the core modules

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

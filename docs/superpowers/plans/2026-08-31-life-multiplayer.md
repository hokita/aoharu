# 人生ゲーム Multiplayer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn 人生ゲーム into an online game for up to four players on separate devices, joined through a lobby with four seat buttons and スタート.

**Architecture:** One Firestore document at `rooms/life` holds the whole room; every client subscribes with `onSnapshot`. The client whose turn it is mints the randomness, folds it through the **existing, unmodified** reducer in `src/core/life/state.ts`, and commits the result in a version-guarded transaction. A new pure module `src/core/life/room.ts` wraps that reducer with seat and lobby logic; `src/firebase.ts` is the only file that touches the SDK.

**Tech Stack:** TypeScript (strict, `noUnusedLocals`), Phaser 3, Vite, Vitest (node environment — every test is pure, no jsdom, no canvas), Firebase Firestore + App Check.

**Spec:** `docs/superpowers/specs/2026-08-31-life-multiplayer-design.md`

## Global Constraints

- **No Phaser imports in `src/core/` or `src/ui/`,** and **no Firebase imports in `src/core/`.** Those layers are pure and unit-tested; `src/scenes/` and `src/firebase.ts` are the only consumers.
- **`src/core/life/state.ts` and `src/core/life/stats.ts` must not be edited.** Their existing tests in `src/__tests__/lifeState.test.ts` and `lifeStats.test.ts` must stay green with zero changes — that is the evidence the seam was right. If a task seems to need an edit there, stop and report.
- **`room.ts` transitions are total.** They return the room unchanged rather than throwing when an action does not apply. A rejected action is normal: two devices can tap the same button at the same moment.
- **Every `room.ts` transition preserves `version` unchanged.** Bumping it belongs to `commitRoom` alone — which write wins is not game logic.
- **`resetRoom` carries `version` forward.** Returning `createRoom()` directly resets it to 0 and breaks every later commit's guard. This is the one trap in the module.
- **Every character the game draws must reach `main.ts`'s font-preload sample** via `LIFE_GLYPHS`. Phaser paints text onto canvas and canvas never reflows when a webfont lands late — a missing DotGothic16 subset is permanent for the session.
- **Toggle `setInteractive()` / `disableInteractive()` alongside visibility, never visibility alone.** A hidden Phaser container's children still land in the pointer hit-test (see `BirdScene.setGameOverUiActive`).
- **Every Firestore listener is unsubscribed on scene `shutdown`.** A leaked listener keeps billing reads for a board nobody is looking at.
- **A `false` return from `commitRoom` is not an error.** The room moved under us; do nothing and re-render from the next snapshot. Never retry in a loop.
- **TDD, red then green,** for every pure module. Scene files are verified by hand in the browser.
- **Test files live flat in `src/__tests__/`** with camelCase names, matching the existing `lifeState.test.ts` / `lifeBoard.test.ts` convention.
- **`tsconfig.json` sets `noUnusedLocals` and `noUnusedParameters`** — an unused import fails `pnpm build`.
- **Biome:** single quotes, 2-space indent, 100-column lines. Run `pnpm lint:fix` before committing.
- Run tests with `pnpm test` (`vitest run`), the type/build gate with `pnpm build`, and the lint gate with `pnpm lint`.

**Task order matters.** Tasks 1–7 add no reachable UI. Task 8 adds a scene registered but unreachable. Task 10 is what makes the lobby reachable, and it comes *after* both scenes exist — `scene.start` on an unregistered key stops the scene and logs `Scene key not found`, leaving a black screen.

---

### Task 1: The client identity

A stable per-browser id, so a reload keeps your seat.

**Files:**
- Create: `src/core/clientId.ts`
- Test: `src/__tests__/clientId.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `getClientId(): string` — Tasks 8 and 9 call it once in `create()`.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/clientId.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';

/** A minimal in-memory localStorage — vitest runs in node, which has none. */
function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

/** The module caches its id, so every reload in a test needs a fresh copy. */
async function loadModule(): Promise<() => string> {
  vi.resetModules();
  return (await import('../core/clientId')).getClientId;
}

describe('getClientId', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the same id every time in one session', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const getClientId = await loadModule();

    expect(getClientId()).toBe(getClientId());
  });

  // The whole point of persisting it: a reload rejoins the seat it held.
  it('keeps the same id across a reload', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const first = (await loadModule())();
    const second = (await loadModule())();

    expect(second).toBe(first);
  });

  it('gives two browsers different ids', async () => {
    vi.stubGlobal('localStorage', memoryStorage());
    const first = (await loadModule())();
    vi.stubGlobal('localStorage', memoryStorage());
    const second = (await loadModule())();

    expect(second).not.toBe(first);
  });

  // Safari private mode throws on write, the same case core/highScore.ts
  // guards. An id that only lasts the session still lets you play.
  it('still returns an id when storage throws', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    const getClientId = await loadModule();

    expect(getClientId().length).toBeGreaterThan(0);
    expect(getClientId()).toBe(getClientId());
  });
});
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `pnpm vitest run src/__tests__/clientId.test.ts`
Expected: FAIL — `Cannot find module '../core/clientId'`.

- [ ] **Step 3: Write the implementation**

Create `src/core/clientId.ts`:

```ts
// A stable identity for this browser, so a reload rejoins the seat it held.
//
// Storage is guarded the way core/highScore.ts guards its own: Safari private
// mode throws on write. Without storage the id still works for this session
// and is lost on reload, which costs the player their seat and nothing more.

const KEY = 'aoharu:clientId';

/** Minted once per session, so a throwing localStorage still returns stably. */
let cached: string | null = null;

export function getClientId(): string {
  if (cached !== null) return cached;

  try {
    const stored = localStorage.getItem(KEY);
    if (stored) {
      cached = stored;
      return stored;
    }
  } catch {
    // Storage unreadable: fall through and mint a session-only id.
  }

  const minted = crypto.randomUUID();
  try {
    localStorage.setItem(KEY, minted);
  } catch {
    // Session-only id: right for this session, gone on reload.
  }
  cached = minted;
  return minted;
}
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `pnpm vitest run src/__tests__/clientId.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
pnpm lint:fix
git add src/core/clientId.ts src/__tests__/clientId.test.ts
git commit -m "人生ゲーム: a stable client id, so a reload keeps your seat"
```

---

### Task 2: The room — seats and the lobby

The room value and everything that happens before スタート.

**Files:**
- Create: `src/core/life/room.ts`
- Test: `src/__tests__/lifeRoom.test.ts`

**Interfaces:**
- Consumes: `LifeState` from `src/core/life/state.ts` (type only, this task).
- Produces: `SEAT_COUNT: number` (4), `SEAT_LABELS: string[]`, `interface Room`, `createRoom(): Room`, `seatOf(room, clientId): number | null`, `claimSeat(room, seat, clientId): Room`, `releaseSeat(room, clientId): Room`, `canStart(room): boolean`. Task 3 extends this file; Tasks 6, 8, 9 consume it.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/lifeRoom.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import {
  canStart,
  claimSeat,
  createRoom,
  releaseSeat,
  type Room,
  SEAT_COUNT,
  seatOf,
} from '../core/life/room';

/** A lobby with the given seats already claimed. */
function lobbyWith(...claims: [number, string][]): Room {
  return claims.reduce((room, [seat, clientId]) => claimSeat(room, seat, clientId), createRoom());
}

describe('createRoom', () => {
  it('is an empty lobby at version 0', () => {
    expect(createRoom()).toEqual({
      phase: 'lobby',
      seats: [null, null, null, null],
      owners: [],
      state: null,
      version: 0,
    });
  });

  it('has one seat per label', () => {
    expect(createRoom().seats).toHaveLength(SEAT_COUNT);
  });
});

describe('claimSeat', () => {
  it('puts the client in an empty seat', () => {
    expect(claimSeat(createRoom(), 1, 'cid-a').seats).toEqual([null, 'cid-a', null, null]);
  });

  it('leaves a seat held by someone else alone', () => {
    const room = lobbyWith([1, 'cid-a']);

    expect(claimSeat(room, 1, 'cid-b')).toBe(room);
  });

  // A mis-tap must not strand a seat that only リセット could free.
  it('releases the client’s previous seat when they claim another', () => {
    const room = claimSeat(lobbyWith([0, 'cid-a']), 2, 'cid-a');

    expect(room.seats).toEqual([null, null, 'cid-a', null]);
  });

  it('is a no-op on an out-of-range seat', () => {
    const room = createRoom();

    expect(claimSeat(room, -1, 'cid-a')).toBe(room);
    expect(claimSeat(room, SEAT_COUNT, 'cid-a')).toBe(room);
  });

  it('leaves the room it was given untouched', () => {
    const before = createRoom();

    claimSeat(before, 0, 'cid-a');

    expect(before.seats).toEqual([null, null, null, null]);
  });

  it('preserves version', () => {
    const room = { ...createRoom(), version: 7 };

    expect(claimSeat(room, 0, 'cid-a').version).toBe(7);
  });
});

describe('releaseSeat', () => {
  it('empties the seat the client holds', () => {
    expect(releaseSeat(lobbyWith([2, 'cid-a']), 'cid-a').seats).toEqual([null, null, null, null]);
  });

  it('is a no-op for a client holding no seat', () => {
    const room = lobbyWith([2, 'cid-a']);

    expect(releaseSeat(room, 'cid-b')).toBe(room);
  });
});

describe('seatOf', () => {
  it('finds the seat a client holds', () => {
    expect(seatOf(lobbyWith([3, 'cid-a']), 'cid-a')).toBe(3);
  });

  it('is null for a client with no seat', () => {
    expect(seatOf(createRoom(), 'cid-a')).toBeNull();
  });

  // Seat 0 is falsy: a caller testing truthiness would read it as "no seat".
  it('returns 0 for the first seat, not null', () => {
    expect(seatOf(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(0);
  });
});

describe('canStart', () => {
  it('is false with nobody seated', () => {
    expect(canStart(createRoom())).toBe(false);
  });

  // A solo run goes through the same lobby as a four-player match.
  it('is true with a single player', () => {
    expect(canStart(lobbyWith([0, 'cid-a']))).toBe(true);
  });

  it('is true with every seat taken', () => {
    expect(canStart(lobbyWith([0, 'a'], [1, 'b'], [2, 'c'], [3, 'd']))).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `pnpm vitest run src/__tests__/lifeRoom.test.ts`
Expected: FAIL — `Cannot find module '../core/life/room'`.

- [ ] **Step 3: Write the implementation**

Create `src/core/life/room.ts`:

```ts
// The room four players share: who holds which seat, and the match running
// between them. Pure and serializable like the state it wraps — the Firestore
// document is this value and nothing else.
//
// Every transition is total: it returns the room unchanged rather than
// throwing when an action does not apply. A rejected action is normal here,
// because two devices can tap the same button at the same moment.

import type { LifeState } from './state';

export const SEAT_COUNT = 4;

/** Seat labels, which double as player names once a match starts. */
export const SEAT_LABELS = ['P1', 'P2', 'P3', 'P4'];

export interface Room {
  phase: 'lobby' | 'playing';
  /** Length SEAT_COUNT: the clientId holding each seat, or null. */
  seats: (string | null)[];
  /** Parallel to state.players: the clientId owning each player. */
  owners: string[];
  /** Null while in the lobby. */
  state: LifeState | null;
  /**
   * Optimistic-concurrency guard, bumped only by `commitRoom`. Every
   * transition here preserves it: which write wins is not game logic.
   */
  version: number;
}

export function createRoom(): Room {
  return {
    phase: 'lobby',
    seats: Array.from({ length: SEAT_COUNT }, () => null),
    owners: [],
    state: null,
    version: 0,
  };
}

/** The seat `clientId` holds, or null. Seat 0 is a real answer, not falsy. */
export function seatOf(room: Room, clientId: string): number | null {
  const seat = room.seats.indexOf(clientId);
  return seat === -1 ? null : seat;
}

/**
 * Claims `seat` for `clientId`.
 *
 * A client holds at most one seat, so claiming a second releases the first —
 * otherwise a mis-tap would strand a seat only リセット could free.
 */
export function claimSeat(room: Room, seat: number, clientId: string): Room {
  if (room.phase !== 'lobby') return room;
  if (seat < 0 || seat >= SEAT_COUNT) return room;

  const holder = room.seats[seat];
  if (holder !== null && holder !== clientId) return room;

  return {
    ...room,
    seats: room.seats.map((current, index) => {
      if (index === seat) return clientId;
      return current === clientId ? null : current;
    }),
  };
}

export function releaseSeat(room: Room, clientId: string): Room {
  if (room.phase !== 'lobby') return room;
  if (seatOf(room, clientId) === null) return room;

  return {
    ...room,
    seats: room.seats.map((current) => (current === clientId ? null : current)),
  };
}

/** Whether スタート should be live: a lobby with at least one player. */
export function canStart(room: Room): boolean {
  return room.phase === 'lobby' && room.seats.some((holder) => holder !== null);
}
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `pnpm vitest run src/__tests__/lifeRoom.test.ts`
Expected: PASS, 14 tests.

- [ ] **Step 5: Commit**

```bash
pnpm lint:fix
git add src/core/life/room.ts src/__tests__/lifeRoom.test.ts
git commit -m "人生ゲーム: the shared room, and claiming a seat in it"
```

---

### Task 3: The room — starting and playing

Where seats become players, and where the existing reducer is wrapped.

**Files:**
- Modify: `src/core/life/room.ts` (append)
- Test: `src/__tests__/lifeRoom.test.ts` (append)

**Interfaces:**
- Consumes: everything from Task 2, plus `createLife`, `reduce`, `type LifeAction` from `src/core/life/state.ts`.
- Produces: `startMatch(room): Room`, `applySpin(room, action: LifeAction): Room`, `resetRoom(room): Room`, `isMyTurn(room, clientId): boolean`.

- [ ] **Step 1: Write the failing test**

Append to `src/__tests__/lifeRoom.test.ts`. Extend the existing import from `'../core/life/room'` to also pull in `applySpin`, `isMyTurn`, `resetRoom`, `SEAT_LABELS`, `startMatch`, and add `import { GOAL_INDEX } from '../core/life/board';`:

```ts
/** A match already under way, started from the given seat claims. */
function playing(...claims: [number, string][]): Room {
  return startMatch(lobbyWith(...claims));
}

describe('startMatch', () => {
  it('opens the match', () => {
    expect(playing([0, 'cid-a']).phase).toBe('playing');
  });

  // The reducer counts players and knows nothing about seats: a P1 + P3 room
  // is a two-player game, not a four-player game with two idle tokens.
  it('makes one player per claimed seat, named for the seat, in seat order', () => {
    const room = playing([2, 'cid-c'], [0, 'cid-a']);

    expect(room.state?.players.map((player) => player.name)).toEqual([
      SEAT_LABELS[0],
      SEAT_LABELS[2],
    ]);
  });

  it('lines owners up with players', () => {
    expect(playing([2, 'cid-c'], [0, 'cid-a']).owners).toEqual(['cid-a', 'cid-c']);
  });

  it('starts a solo match with one player', () => {
    expect(playing([1, 'cid-b']).state?.players).toHaveLength(1);
  });

  it('is a no-op with nobody seated', () => {
    const room = createRoom();

    expect(startMatch(room)).toBe(room);
  });

  it('is a no-op on a match already running', () => {
    const room = playing([0, 'cid-a']);

    expect(startMatch(room)).toBe(room);
  });

  it('preserves version', () => {
    expect(startMatch({ ...lobbyWith([0, 'cid-a']), version: 5 }).version).toBe(5);
  });
});

describe('applySpin', () => {
  it('moves the acting player through the reducer', () => {
    const room = applySpin(playing([0, 'cid-a']), { type: 'spin', roll: 3, draw: 0.5 });

    expect(room.state?.players[0].position).toBe(3);
  });

  it('is a no-op in the lobby', () => {
    const room = lobbyWith([0, 'cid-a']);

    expect(applySpin(room, { type: 'spin', roll: 3, draw: 0.5 })).toBe(room);
  });

  it('preserves version', () => {
    const room = { ...playing([0, 'cid-a']), version: 9 };

    expect(applySpin(room, { type: 'spin', roll: 1, draw: 0 }).version).toBe(9);
  });
});

describe('resetRoom', () => {
  it('returns an empty lobby', () => {
    const reset = resetRoom(playing([0, 'cid-a'], [1, 'cid-b']));

    expect(reset.phase).toBe('lobby');
    expect(reset.seats).toEqual([null, null, null, null]);
    expect(reset.owners).toEqual([]);
    expect(reset.state).toBeNull();
  });

  // The trap in this module: createRoom() alone would reset version to 0 and
  // every later commit would fail its guard against the stored document.
  it('carries the version forward rather than resetting it', () => {
    expect(resetRoom({ ...createRoom(), version: 12 }).version).toBe(12);
  });
});

describe('isMyTurn', () => {
  it('is true for the owner of the acting player', () => {
    expect(isMyTurn(playing([0, 'cid-a'], [1, 'cid-b']), 'cid-a')).toBe(true);
  });

  it('is false for a player waiting their turn', () => {
    expect(isMyTurn(playing([0, 'cid-a'], [1, 'cid-b']), 'cid-b')).toBe(false);
  });

  it('is false for a spectator', () => {
    expect(isMyTurn(playing([0, 'cid-a']), 'cid-z')).toBe(false);
  });

  it('is false in the lobby', () => {
    expect(isMyTurn(lobbyWith([0, 'cid-a']), 'cid-a')).toBe(false);
  });

  it('follows the turn to the next player', () => {
    const room = applySpin(playing([0, 'cid-a'], [1, 'cid-b']), {
      type: 'spin',
      roll: 2,
      draw: 0,
    });

    expect(isMyTurn(room, 'cid-a')).toBe(false);
    expect(isMyTurn(room, 'cid-b')).toBe(true);
  });

  // A finished match must not leave a live ルーレット on the last player's
  // device, under the result panel.
  it('is false once the match is finished', () => {
    let room = playing([0, 'cid-a']);
    while (room.state?.finished === false) {
      room = applySpin(room, { type: 'spin', roll: 6, draw: 0 });
    }

    expect(room.state?.players[0].position).toBe(GOAL_INDEX);
    expect(isMyTurn(room, 'cid-a')).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `pnpm vitest run src/__tests__/lifeRoom.test.ts`
Expected: FAIL — `startMatch is not exported by ../core/life/room`.

- [ ] **Step 3: Write the implementation**

In `src/core/life/room.ts`, widen the import at the top from a type-only import to:

```ts
import { createLife, type LifeAction, type LifeState, reduce } from './state';
```

Then append:

```ts
/**
 * Opens the match.
 *
 * Claimed seats produce both arrays in seat order, so a P1 + P3 room yields
 * two players named P1 and P3. `owners` is the whole bridge between seats and
 * players: it lives here so the reducer never learns that seats exist.
 */
export function startMatch(room: Room): Room {
  if (!canStart(room)) return room;

  const claimed = room.seats
    .map((clientId, seat) => ({ clientId, seat }))
    .filter((entry): entry is { clientId: string; seat: number } => entry.clientId !== null);

  return {
    ...room,
    phase: 'playing',
    owners: claimed.map((entry) => entry.clientId),
    state: createLife(claimed.map((entry) => SEAT_LABELS[entry.seat])),
  };
}

export function applySpin(room: Room, action: LifeAction): Room {
  if (room.phase !== 'playing' || room.state === null) return room;

  return { ...room, state: reduce(room.state, action) };
}

/**
 * A fresh lobby that carries `version` forward.
 *
 * Returning `createRoom()` alone would reset the version to 0, and every
 * later commit would fail its guard against the stored document. This is the
 * one trap in this module.
 */
export function resetRoom(room: Room): Room {
  return { ...createRoom(), version: room.version };
}

/** Whether `clientId` may spin right now. */
export function isMyTurn(room: Room, clientId: string): boolean {
  if (room.phase !== 'playing' || room.state === null) return false;
  if (room.state.finished) return false;

  return room.owners[room.state.turn] === clientId;
}
```

- [ ] **Step 4: Run the whole suite and watch it pass**

Run: `pnpm test`
Expected: PASS. `lifeState.test.ts` and `lifeStats.test.ts` pass **unchanged** — confirm you have not edited either file or the modules they cover.

- [ ] **Step 5: Commit**

```bash
pnpm lint:fix
git add src/core/life/room.ts src/__tests__/lifeRoom.test.ts
git commit -m "人生ゲーム: start a match from claimed seats, and own its turns"
```

---

### Task 4: Four tokens on one tile

**Files:**
- Modify: `src/ui/lifeLayout.ts`
- Test: `src/__tests__/lifeLayout.test.ts` (append)

**Interfaces:**
- Consumes: `tileCenter`, `TILE_SIZE` from the same file.
- Produces: `tokenCenter(index: number, player: number): { x: number; y: number }` and `TOKEN_RADIUS: number` — Task 9 uses both. This replaces the private `tokenCenter` currently inside `LifeScene`, which Task 9 deletes.

- [ ] **Step 1: Write the failing test**

Append to `src/__tests__/lifeLayout.test.ts`, extending the existing import from `'../ui/lifeLayout'` to include `TOKEN_RADIUS` and `tokenCenter`:

```ts
describe('tokenCenter', () => {
  // A token at the tile centre covers the tier icon, which is the only thing
  // a tile says.
  it('parks the token off the tile centre', () => {
    const centre = tileCenter(5);
    const token = tokenCenter(5, 0);

    expect(token.x).not.toBe(centre.x);
    expect(token.y).not.toBe(centre.y);
  });

  it('gives all four players their own corner of a tile', () => {
    const spots = [0, 1, 2, 3].map((player) => tokenCenter(7, player));
    const distinct = new Set(spots.map(({ x, y }) => `${x},${y}`));

    expect(distinct.size).toBe(4);
  });

  it('keeps every token inside its tile', () => {
    const centre = tileCenter(7);

    for (const player of [0, 1, 2, 3]) {
      const { x, y } = tokenCenter(7, player);

      expect(Math.abs(x - centre.x) + TOKEN_RADIUS).toBeLessThanOrEqual(TILE_SIZE / 2);
      expect(Math.abs(y - centre.y) + TOKEN_RADIUS).toBeLessThanOrEqual(TILE_SIZE / 2);
    }
  });

  // Four tokens sharing a tile must read as four, not as one blob.
  it('keeps two tokens on one tile from overlapping', () => {
    const spots = [0, 1, 2, 3].map((player) => tokenCenter(7, player));

    for (let a = 0; a < spots.length; a++) {
      for (let b = a + 1; b < spots.length; b++) {
        const gap = Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y);

        expect(gap).toBeGreaterThan(TOKEN_RADIUS * 2);
      }
    }
  });

  it('moves with its tile', () => {
    expect(tokenCenter(1, 0).x).not.toBe(tokenCenter(0, 0).x);
  });
});
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `pnpm vitest run src/__tests__/lifeLayout.test.ts`
Expected: FAIL — `tokenCenter is not exported by ../ui/lifeLayout`.

- [ ] **Step 3: Write the implementation**

Append to `src/ui/lifeLayout.ts`:

```ts
export const TOKEN_RADIUS = 15;
/** Distance from the tile edge to a token's centre. */
const TOKEN_INSET = 16;

/**
 * Where player `player`'s token sits on tile `index`.
 *
 * One corner each rather than the tile centre, for two reasons: a token in
 * the middle covers the tier icon, which is the only thing a tile says; and
 * four players sharing a square have to read as four tokens, not one blob.
 */
export function tokenCenter(index: number, player: number): { x: number; y: number } {
  const { x, y } = tileCenter(index);
  const left = player % 2 === 0;
  const top = player < 2;

  return {
    x: left ? x - TILE_SIZE / 2 + TOKEN_INSET : x + TILE_SIZE / 2 - TOKEN_INSET,
    y: top ? y - TILE_SIZE / 2 + TOKEN_INSET : y + TILE_SIZE / 2 - TOKEN_INSET,
  };
}
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `pnpm vitest run src/__tests__/lifeLayout.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
pnpm lint:fix
git add src/ui/lifeLayout.ts src/__tests__/lifeLayout.test.ts
git commit -m "人生ゲーム: a corner of the tile for each player's token"
```

---

### Task 5: The new UI strings reach the font preload

**Files:**
- Modify: `src/core/life/board.ts` (the `UI_TEXT` constant only)
- Test: `src/__tests__/lifeBoard.test.ts` (append)

**Interfaces:**
- Consumes: nothing new.
- Produces: nothing new. `LIFE_GLYPHS` simply grows to cover the multiplayer copy Tasks 8 and 9 draw.

- [ ] **Step 1: Write the failing test**

Append to `src/__tests__/lifeBoard.test.ts`, inside the existing `describe('LIFE_GLYPHS', ...)` block:

```ts
  // The lobby and the multiplayer board draw these; a character missing here
  // renders in the fallback font for the whole session.
  it('covers the lobby and multiplayer copy', () => {
    const copy =
      'プレイヤーをえらぶスタートリセット空あなた使用中' +
      'のばんかんせん中位せつぞくできませんP1P2P3P4';
    const missing = [...new Set(copy)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `pnpm vitest run src/__tests__/lifeBoard.test.ts`
Expected: FAIL — the missing array lists the lobby characters.

- [ ] **Step 3: Write the implementation**

In `src/core/life/board.ts`, replace the `UI_TEXT` constant with:

```ts
/** Every fixed string the game and its menu card draw, outside the events. */
const UI_TEXT =
  '人生ゲームルーレットをまわして、ゴールへ' +
  'つぎへ総合ベストもう一度メニューへ開発中あなたゴール！' +
  // The multiplayer lobby, turn banner and result ranking.
  'プレイヤーをえらぶスタートリセット空使用中のばんかんせん中位せつぞくできません' +
  STAT_KEYS.map((key) => STAT_LABELS[key]).join('') +
  'P+-0123456789';
```

- [ ] **Step 4: Run the test and watch it pass**

Run: `pnpm vitest run src/__tests__/lifeBoard.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
pnpm lint:fix
git add src/core/life/board.ts src/__tests__/lifeBoard.test.ts
git commit -m "人生ゲーム: preload the glyphs the lobby and turn banner draw"
```

---

### Task 6: The Firestore glue and App Check

The only file that touches the SDK. Not unit-tested, matching `fetchTop` and `submitScoreOnline` — it is thin glue over the SDK, and the logic it serves is already covered in `room.ts`.

**This task needs one value from the Firebase console.** Get it in Step 1; the rest of the task cannot be completed without it.

**Files:**
- Modify: `src/firebase.ts`

**Interfaces:**
- Consumes: `type Room` from `src/core/life/room.ts`.
- Produces: `subscribeRoom(onChange: (room: Room | null) => void, onError: (error: Error) => void): () => void` and `commitRoom(next: Room, expectedVersion: number): Promise<boolean>` — Tasks 8 and 9 call both.

- [ ] **Step 1: Register App Check in the Firebase console and get the site key**

In the Firebase console for project `aoharu-34d5b0`:
1. **App Check → Apps →** select the web app → **reCAPTCHA Enterprise → Register.**
2. Follow the link to create a reCAPTCHA Enterprise key for the site if one does not exist, then copy the **site key** (a public value, like `apiKey` — safe to commit).
3. **Leave enforcement OFF.** Task 11 turns it on, after evidence. Turning it on now would break the existing 青鳥 leaderboard for every visitor if the registration is wrong.

- [ ] **Step 2: Add the App Check initialisation**

In `src/firebase.ts`, add to the imports:

```ts
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
```

and extend the Firestore import to:

```ts
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  runTransaction,
} from 'firebase/firestore';
```

and add:

```ts
import type { Room } from './core/life/room';
```

Immediately after the `initializeApp({...})` call and **before** `getFirestore`, insert (pasting the site key from Step 1):

```ts
/** Public, like apiKey: it identifies the site, it does not authorise it. */
const RECAPTCHA_SITE_KEY = 'PASTE_THE_SITE_KEY_FROM_STEP_1';

// App Check attests that a request comes from this app, which is what makes a
// publicly writable rooms/life document safe: security rules can bound the
// document's shape but cannot tell a legal move from an invented one.
if (import.meta.env.DEV) {
  // Prints a debug token to the browser console on first run. Register it under
  // App Check → Apps → Manage debug tokens, or local dev cannot write.
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
    true;
}
initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
  isTokenAutoRefreshEnabled: true,
});
```

- [ ] **Step 3: Add the room glue**

Append to `src/firebase.ts`:

```ts
const roomRef = doc(db, 'rooms', 'life');

/**
 * Live updates for the shared room, `null` while the document does not exist.
 *
 * Returns its unsubscribe — call it on scene shutdown. A listener that
 * outlives its scene keeps billing reads for a board nobody is looking at.
 */
export function subscribeRoom(
  onChange: (room: Room | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    roomRef,
    (snap) => onChange(snap.exists() ? (snap.data() as Room) : null),
    onError,
  );
}

/**
 * Writes `next`, but only if nobody else wrote first.
 *
 * Returns false when the guard rejects the write. That is not an error: the
 * room moved under us, and the next snapshot carries the truth — so the caller
 * does nothing rather than retrying. An absent document reads as version 0,
 * which is what lets the first visitor create it.
 */
export async function commitRoom(next: Room, expectedVersion: number): Promise<boolean> {
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(roomRef);
    const current = snap.exists() ? (snap.data() as Room).version : 0;
    if (current !== expectedVersion) return false;

    tx.set(roomRef, { ...next, version: expectedVersion + 1 });
    return true;
  });
}
```

- [ ] **Step 4: Verify it compiles**

Run: `pnpm build`
Expected: PASS. No unused imports (`noUnusedLocals` is on).

- [ ] **Step 5: Commit**

```bash
pnpm lint:fix
git add src/firebase.ts
git commit -m "人生ゲーム: subscribe to the shared room, and guard writes to it"
```

---

### Task 7: The security rules for the room

**Files:**
- Modify: `firestore.rules`

**Interfaces:**
- Consumes: the `Room` shape from Task 2 — the key set must match exactly.
- Produces: nothing code-level. Tasks 8–10 need these rules deployed to write.

- [ ] **Step 1: Write the rules**

Replace `firestore.rules` with:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /leaderboards/{gameKey} {
      allow read: if true;
      allow write: if false;
    }

    // The 人生ゲーム room every player shares.
    //
    // Client-authoritative by design: these rules bound the document's shape,
    // but they cannot re-run the reducer, so they cannot tell a legal move
    // from an invented one. Cheating is worth nothing in a game for four
    // friends with no leaderboard attached. What matters is that App Check
    // bounds who may write at all — see src/firebase.ts.
    match /rooms/life {
      allow read: if true;
      allow create: if isValidRoom() && request.resource.data.version == 1;
      allow update: if isValidRoom()
                    && request.resource.data.version == resource.data.version + 1;
      allow delete: if false;
    }

    function isValidRoom() {
      return request.resource.data.keys().hasOnly(
               ['phase', 'seats', 'owners', 'state', 'version'])
          && request.resource.data.keys().hasAll(
               ['phase', 'seats', 'owners', 'state', 'version'])
          && request.resource.data.phase in ['lobby', 'playing']
          && request.resource.data.seats is list
          && request.resource.data.seats.size() == 4
          && request.resource.data.owners is list
          && request.resource.data.owners.size() <= 4
          && request.resource.data.version is int;
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

The catch-all deny below stays: Firestore allows an operation if **any** rule allows it, which is how `leaderboards` already works alongside it.

- [ ] **Step 2: Check the rules compile**

Run: `npx firebase-tools@15.28.2 emulators:start --only firestore --project aoharu-34d5b0`
Expected: the emulator starts without a rules compilation error. Stop it with Ctrl-C.

If it reports a syntax error, fix it before continuing — a rules file that does not compile fails the deploy for the whole project, including the working leaderboard.

- [ ] **Step 3: Deploy the rules**

Run: `npx firebase-tools@15.28.2 deploy --only firestore:rules --project aoharu-34d5b0`
Expected: `Deploy complete!`

- [ ] **Step 4: Verify the leaderboard still reads**

Run `pnpm dev`, open the app, open 青鳥's ランキング.
Expected: the leaderboard loads as before. The rules change must not have touched it.

- [ ] **Step 5: Commit**

```bash
git add firestore.rules
git commit -m "人生ゲーム: rules bounding the shape of the shared room"
```

---

### Task 8: The lobby scene

The player page. Registered in `main.ts` but **not yet reachable** — the menu card still points at `Life` until Task 10.

**Files:**
- Create: `src/scenes/LifeLobbyScene.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `getClientId` (Task 1); `canStart`, `claimSeat`, `createRoom`, `releaseSeat`, `resetRoom`, `type Room`, `SEAT_COUNT`, `SEAT_LABELS`, `seatOf`, `startMatch` (Tasks 2–3); `commitRoom`, `subscribeRoom` (Task 6).
- Produces: the Phaser scene key `'LifeLobby'` — Tasks 9 and 10 start it by that name.

- [ ] **Step 1: Write the scene**

Create `src/scenes/LifeLobbyScene.ts`:

```ts
import Phaser from 'phaser';

import { getClientId } from '../core/clientId';
import {
  canStart,
  claimSeat,
  createRoom,
  releaseSeat,
  resetRoom,
  type Room,
  SEAT_COUNT,
  SEAT_LABELS,
  seatOf,
  startMatch,
} from '../core/life/room';
import { commitRoom, subscribeRoom } from '../firebase';
import { HEIGHT, WIDTH } from '../gameConfig';

const TEXT_STYLE = { fontFamily: '"DotGothic16", sans-serif', color: '#e8f4ff' };
const ACCENT = 0xffb347;
const ACCENT_CSS = '#ffb347';
const DIM = '#9fb4d8';
const IDLE_FILL = 0x1d2b4d;
const IDLE_STROKE = 0x2c3c63;

const SEAT_TOP = 268;
const SEAT_HEIGHT = 66;
const SEAT_GAP = 16;
const SEAT_WIDTH = 300;

/** Insets from the bottom of the canvas — safe-area clearance lives in-scene. */
const START_Y = HEIGHT - 168;
const RESET_Y = HEIGHT - 92;

export class LifeLobbyScene extends Phaser.Scene {
  private room: Room = createRoom();
  private clientId = '';
  private unsubscribe: (() => void) | null = null;
  private offline = false;

  private seatButtons!: Phaser.GameObjects.Rectangle[];
  private seatStates!: Phaser.GameObjects.Text[];
  private startButton!: Phaser.GameObjects.Rectangle;
  private startLabel!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super('LifeLobby');
  }

  create(): void {
    // Every per-visit field is set here rather than in an initializer: Phaser
    // reuses the scene instance across scene.start.
    this.clientId = getClientId();
    this.room = createRoom();
    this.offline = false;

    const g = this.add.graphics();
    g.fillGradientStyle(0x0a1430, 0x0a1430, 0x1b2b52, 0x1b2b52, 1);
    g.fillRect(0, 0, WIDTH, HEIGHT);

    this.add
      .text(WIDTH / 2, 128, '人生ゲーム', { ...TEXT_STYLE, fontSize: '34px' })
      .setOrigin(0.5);
    this.add
      .text(WIDTH / 2, 184, 'プレイヤーをえらぶ', {
        ...TEXT_STYLE,
        fontSize: '19px',
        color: DIM,
      })
      .setOrigin(0.5);

    this.buildSeats();

    this.startButton = this.add
      .rectangle(WIDTH / 2, START_Y, 260, 60, ACCENT)
      .on('pointerdown', () => this.commit(startMatch(this.room)));
    this.startLabel = this.add
      .text(WIDTH / 2, START_Y, 'スタート', {
        ...TEXT_STYLE,
        fontSize: '26px',
        color: '#06121f',
      })
      .setOrigin(0.5);

    // Always live: a seat held by a closed tab is freed no other way.
    this.add
      .rectangle(WIDTH / 2, RESET_Y, 260, 52, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.commit(resetRoom(this.room)));
    this.add
      .text(WIDTH / 2, RESET_Y, 'リセット', { ...TEXT_STYLE, fontSize: '22px' })
      .setOrigin(0.5);

    this.statusText = this.add
      .text(WIDTH / 2, RESET_Y - 46, '', { ...TEXT_STYLE, fontSize: '16px', color: DIM })
      .setOrigin(0.5);

    this.render();

    this.unsubscribe = subscribeRoom(
      (room) => this.onRoom(room),
      () => this.onError(),
    );
    // A listener that outlives its scene keeps billing reads for a lobby
    // nobody is looking at.
    this.events.once('shutdown', () => {
      this.unsubscribe?.();
      this.unsubscribe = null;
    });
  }

  private buildSeats(): void {
    this.seatButtons = [];
    this.seatStates = [];

    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const y = SEAT_TOP + seat * (SEAT_HEIGHT + SEAT_GAP);

      this.seatButtons.push(
        this.add
          .rectangle(WIDTH / 2, y, SEAT_WIDTH, SEAT_HEIGHT, IDLE_FILL)
          .setStrokeStyle(2, IDLE_STROKE)
          .on('pointerdown', () => this.toggleSeat(seat)),
      );
      this.add
        .text(WIDTH / 2 - SEAT_WIDTH / 2 + 22, y, SEAT_LABELS[seat], {
          ...TEXT_STYLE,
          fontSize: '24px',
        })
        .setOrigin(0, 0.5);
      this.seatStates.push(
        this.add
          .text(WIDTH / 2 + SEAT_WIDTH / 2 - 22, y, '空', {
            ...TEXT_STYLE,
            fontSize: '19px',
            color: DIM,
          })
          .setOrigin(1, 0.5),
      );
    }
  }

  private onRoom(room: Room | null): void {
    this.offline = false;
    this.room = room ?? createRoom();

    // Someone already pressed スタート. The board is the only place to be,
    // whether this player holds a seat or is about to spectate.
    if (this.room.phase === 'playing') {
      this.scene.start('Life');
      return;
    }
    this.render();
  }

  private onError(): void {
    this.offline = true;
    this.render();
  }

  private render(): void {
    for (let seat = 0; seat < SEAT_COUNT; seat++) {
      const holder = this.room.seats[seat];
      const mine = holder === this.clientId;

      let state = '空';
      if (mine) state = 'あなた';
      else if (holder !== null) state = '使用中';

      this.seatStates[seat].setText(state).setColor(mine ? ACCENT_CSS : DIM);
      this.seatButtons[seat].setStrokeStyle(2, mine ? ACCENT : IDLE_STROKE);

      // Visibility alone is never enough in Phaser: an interactive object
      // still lands in the pointer hit-test.
      if (!this.offline && (holder === null || mine)) {
        this.seatButtons[seat].setInteractive({ useHandCursor: true });
      } else {
        this.seatButtons[seat].disableInteractive();
      }
    }

    const live = !this.offline && canStart(this.room);
    this.startButton.setFillStyle(live ? ACCENT : 0x3a4560);
    this.startLabel.setColor(live ? '#06121f' : DIM);
    if (live) this.startButton.setInteractive({ useHandCursor: true });
    else this.startButton.disableInteractive();

    this.statusText.setText(this.offline ? 'せつぞくできません' : '');
  }

  private toggleSeat(seat: number): void {
    const next =
      seatOf(this.room, this.clientId) === seat
        ? releaseSeat(this.room, this.clientId)
        : claimSeat(this.room, seat, this.clientId);

    this.commit(next);
  }

  /**
   * A rejected commit is not an error: the room moved under us and the next
   * snapshot carries the truth. Nothing to retry, nothing to tell the player.
   */
  private commit(next: Room): void {
    void commitRoom(next, this.room.version).catch((error) => {
      console.warn('room commit rejected', error);
    });
  }
}
```

- [ ] **Step 2: Register the scene**

In `src/main.ts`, add the import:

```ts
import { LifeLobbyScene } from './scenes/LifeLobbyScene';
```

and extend the scene list:

```ts
    scene: [MenuScene, BirdScene, LifeScene, LifeLobbyScene],
```

- [ ] **Step 3: Verify it compiles**

Run: `pnpm build`
Expected: PASS.

- [ ] **Step 4: Verify the app still runs**

Run `pnpm dev` and open `/?debug=true`.
Expected: the menu shows both cards and the 人生ゲーム card still opens the old single-player board. The lobby is registered but unreachable — that is correct at this point.

- [ ] **Step 5: Commit**

```bash
pnpm lint:fix
git add src/scenes/LifeLobbyScene.ts src/main.ts
git commit -m "人生ゲーム: the lobby where players claim a seat"
```

---

### Task 9: The multiplayer board

Rewires `LifeScene` from a local single-player run to a view over the shared room.

**Files:**
- Modify: `src/scenes/LifeScene.ts`

**Interfaces:**
- Consumes: `getClientId` (Task 1); `applySpin`, `isMyTurn`, `createRoom`, `resetRoom`, `type Room`, `SEAT_COUNT` (Tasks 2–3); `TOKEN_RADIUS`, `tokenCenter` (Task 4); `commitRoom`, `subscribeRoom` (Task 6); the scene key `'LifeLobby'` (Task 8).
- Produces: nothing consumed elsewhere. Keeps the scene key `'Life'`, so `saveBest(this.scene.key, …)` keeps writing `aoharu:best:Life` and existing local bests survive.

- [ ] **Step 1: Replace the imports and fields**

At the top of `src/scenes/LifeScene.ts`, replace the import block with:

```ts
import Phaser from 'phaser';

import { getClientId } from '../core/clientId';
import { saveBest } from '../core/highScore';
import { BOARD, GOAL_INDEX, type LifeEvent, type Tier } from '../core/life/board';
import {
  applySpin,
  createRoom,
  isMyTurn,
  resetRoom,
  type Room,
  SEAT_COUNT,
} from '../core/life/room';
import { type LifeState, rollRoulette, type TurnLog } from '../core/life/state';
import { isGain, STAT_KEYS, STAT_LABELS, type StatKey, score } from '../core/life/stats';
import { HEIGHT, WIDTH } from '../gameConfig';
import { TILE_SIZE, tileCenter, TOKEN_RADIUS, tokenCenter } from '../ui/lifeLayout';
import { commitRoom, subscribeRoom } from '../firebase';
```

Delete the private `tokenCenter` helper near the top of the file — it now lives in `lifeLayout.ts`.

Add, below the existing colour constants:

```ts
/** One per seat, from the board's own palette. */
const TOKEN_COLORS = [0xffb347, 0x7ddf8f, 0x8fc7ff, 0xff8a8a];

/** Where the turn banner sits, between the stat HUD and the board. */
const TURN_Y = 150;

/** リセット on the board itself: a spectator's only way back to the lobby. */
const BOARD_RESET_X = WIDTH - 56;
```

Change `ROULETTE_Y` from `130` to `118` so the banner has room.

Replace the class's field block with:

```ts
  private room: Room = createRoom();
  private clientId = '';
  private unsubscribe: (() => void) | null = null;
  /** The state currently drawn on screen, which trails the room during a walk. */
  private state: LifeState | null = null;
  /** States waiting to be animated, in the order they arrived. */
  private pending: LifeState[] = [];
  private animating = false;
  /** The first snapshot is rendered, never animated. */
  private rendered = false;
  /** Resumes the queue when the event popup is dismissed. */
  private resume: (() => void) | null = null;

  private tokens!: Phaser.GameObjects.Arc[];
  private statTexts!: Record<StatKey, Phaser.GameObjects.Text>;
  private turnText!: Phaser.GameObjects.Text;
  private rouletteText!: Phaser.GameObjects.Text;
  private spinButton!: Phaser.GameObjects.Rectangle;
  private spinLabel!: Phaser.GameObjects.Text;
  private boardResetButton!: Phaser.GameObjects.Rectangle;

  private eventUi!: Phaser.GameObjects.Container;
  private eventIcon!: Phaser.GameObjects.Text;
  private eventLabel!: Phaser.GameObjects.Text;
  private effectTexts!: Phaser.GameObjects.Text[];
  private nextButton!: Phaser.GameObjects.Rectangle;

  private resultUi!: Phaser.GameObjects.Container;
  private resultRows!: Phaser.GameObjects.Text[];
  private bestText!: Phaser.GameObjects.Text;
  private resetButton!: Phaser.GameObjects.Rectangle;
  private toMenuButton!: Phaser.GameObjects.Rectangle;
```

- [ ] **Step 2: Replace `create` and delete `resetRun`**

Replace the whole `create()` method with:

```ts
  create(): void {
    this.clientId = getClientId();
    this.room = createRoom();
    this.state = null;
    this.pending = [];
    this.animating = false;
    this.rendered = false;
    this.resume = null;

    this.drawBackground();
    this.drawBoard();
    this.buildStatHud();

    this.turnText = this.add
      .text(WIDTH / 2, TURN_Y, '', { ...TEXT_STYLE, fontSize: '20px' })
      .setOrigin(0.5);
    this.rouletteText = this.add
      .text(WIDTH / 2, ROULETTE_Y, '-', { ...TEXT_STYLE, fontSize: '30px', color: ACCENT_CSS })
      .setOrigin(0.5);

    const start = tokenCenter(0, 0);
    this.tokens = Array.from({ length: SEAT_COUNT }, (_, player) =>
      this.add
        .circle(start.x, start.y, TOKEN_RADIUS, TOKEN_COLORS[player])
        .setStrokeStyle(2, 0x06121f)
        .setDepth(10)
        .setVisible(false),
    );

    this.spinButton = this.add
      .rectangle(WIDTH / 2, SPIN_BUTTON_Y, 220, 56, ACCENT)
      .on('pointerdown', () => this.takeTurn());
    this.spinLabel = this.add
      .text(WIDTH / 2, SPIN_BUTTON_Y, 'ルーレット', {
        ...TEXT_STYLE,
        fontSize: '24px',
        color: '#06121f',
      })
      .setOrigin(0.5);

    // Always live, and deliberately not part of the result panel: a spectator
    // never sees that panel, and リセット is their only way back to the lobby.
    this.boardResetButton = this.add
      .rectangle(BOARD_RESET_X, TURN_Y, 88, 32, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.commitReset());
    this.add
      .text(BOARD_RESET_X, TURN_Y, 'リセット', { ...TEXT_STYLE, fontSize: '15px' })
      .setOrigin(0.5);

    this.buildEventUi();
    this.buildResultUi();
    this.setSpinActive(false);

    this.unsubscribe = subscribeRoom(
      (room) => this.onRoom(room),
      () => this.onError(),
    );
    this.events.once('shutdown', () => {
      this.unsubscribe?.();
      this.unsubscribe = null;
    });
  }
```

Delete the `resetRun()` method entirely — a run is no longer local to the scene.

- [ ] **Step 3: Add the snapshot and queue methods**

Add these methods to the class:

```ts
  private onRoom(room: Room | null): void {
    // Someone pressed リセット. Everyone goes back to the lobby together.
    if (room === null || room.phase === 'lobby') {
      this.scene.start('LifeLobby');
      return;
    }

    this.room = room;
    if (room.state === null) return;

    // The first snapshot is where we came in: render it, never animate it. A
    // spectator arriving mid-match, or a player reloading, would otherwise
    // animate a turn they never saw.
    if (!this.rendered) {
      this.rendered = true;
      this.renderAll(room.state);
      return;
    }

    this.pending.push(room.state);
    this.drain();
  }

  private onError(): void {
    this.turnText.setText('せつぞくできません');
    this.setSpinActive(false);
    this.boardResetButton.disableInteractive();
  }

  /** Plays queued states one at a time, so a fast turn never cuts off a walk. */
  private drain(): void {
    if (this.animating) return;

    const next = this.pending.shift();
    if (next === undefined) return;

    this.animating = true;
    this.playTurn(next, () => {
      this.animating = false;
      this.drain();
    });
  }

  private playTurn(state: LifeState, done: () => void): void {
    const log = state.last;
    if (log === null) {
      this.renderAll(state);
      done();
      return;
    }

    this.setSpinActive(false);
    this.spinRoulette(log.roll, () => {
      this.walk(log.player, log.from, log.to, () => this.reveal(log, state, done));
    });
  }

  /** The player index this device controls, or null when spectating. */
  private myPlayerIndex(): number | null {
    const index = this.room.owners.indexOf(this.clientId);
    return index === -1 ? null : index;
  }
```

- [ ] **Step 4: Replace the rendering and turn methods**

Replace `renderStats`, `takeTurn`, `spinRoulette`, `walk`, `reveal`, `dismissEvent`, `finishTurn` and `showResult` with:

```ts
  /** Draws a state whole, with no animation. */
  private renderAll(state: LifeState): void {
    this.state = state;

    state.players.forEach((player, index) => {
      const { x, y } = tokenCenter(player.position, index);
      this.tokens[index].setPosition(x, y).setVisible(true);
    });
    for (let index = state.players.length; index < SEAT_COUNT; index++) {
      this.tokens[index].setVisible(false);
    }

    this.rouletteText.setText(state.last ? String(state.last.roll) : '-');
    this.renderStats();
    this.renderTurn();
    this.setEventActive(false);

    if (state.finished) {
      this.showResult();
    } else {
      this.setResultActive(false);
      this.setSpinActive(isMyTurn(this.room, this.clientId));
    }
  }

  /** Your own six stats. A spectator watches whoever is acting instead. */
  private renderStats(): void {
    const state = this.state;
    if (state === null) return;

    const { stats } = state.players[this.myPlayerIndex() ?? state.turn];
    for (const key of STAT_KEYS) {
      this.statTexts[key].setText(`${STAT_LABELS[key]} ${stats[key]}`);
    }
  }

  private renderTurn(): void {
    const state = this.state;
    if (state === null) return;

    if (this.myPlayerIndex() === null) {
      this.turnText.setText('かんせん中');
      return;
    }
    this.turnText.setText(
      isMyTurn(this.room, this.clientId)
        ? 'あなたのばん'
        : `${state.players[state.turn].name} のばん`,
    );
  }

  /**
   * Mints a turn and commits it. Nothing animates here: this device waits for
   * its own snapshot like every other, so all four render from one document
   * rather than from a local guess.
   */
  private takeTurn(): void {
    if (!isMyTurn(this.room, this.clientId)) return;
    this.setSpinActive(false);

    const roll = rollRoulette(Math.random);
    const draw = Math.random();
    void commitRoom(applySpin(this.room, { type: 'spin', roll, draw }), this.room.version).catch(
      (error) => {
        console.warn('spin rejected', error);
      },
    );
  }

  /** Flickers through numbers, then settles on `roll` and calls `done`. */
  private spinRoulette(roll: number, done: () => void): void {
    let tick = 0;
    this.time.addEvent({
      delay: SPIN_DURATION / SPIN_TICKS,
      repeat: SPIN_TICKS - 1,
      callback: () => {
        tick += 1;
        const last = tick === SPIN_TICKS;
        // The flicker is decoration: the real roll was minted on the acting
        // device and already folded into the state being replayed.
        this.rouletteText.setText(String(last ? roll : rollRoulette(Math.random)));
        if (last) done();
      },
    });
  }

  /** Hops one player's token a square at a time from `from` to `to`. */
  private walk(player: number, from: number, to: number, done: () => void): void {
    if (to === from) {
      done();
      return;
    }
    let at = from;
    const hop = (): void => {
      at += 1;
      const { x, y } = tokenCenter(at, player);
      this.tweens.add({
        targets: this.tokens[player],
        x,
        y,
        duration: HOP_DURATION,
        ease: 'Sine.easeInOut',
        onComplete: () => (at < to ? hop() : done()),
      });
    };
    hop();
  }

  /**
   * What the tile would not say.
   *
   * `done` is held until つぎへ is pressed, so the queue waits for this player
   * to read the popup rather than skipping past it.
   */
  private reveal(log: TurnLog, state: LifeState, done: () => void): void {
    this.state = state;

    if (log.event === null) {
      this.finishTurn();
      done();
      return;
    }

    const square = BOARD[log.to];
    this.eventIcon.setText(square.tier ? TIER_STYLE[square.tier].icon : '');
    this.eventLabel.setText(log.event.label);
    this.renderEffects(log.event);
    this.resume = done;
    this.setEventActive(true);
  }

  /** Local only: dismissing a popup writes nothing and blocks nobody else. */
  private dismissEvent(): void {
    this.setEventActive(false);
    this.finishTurn();

    const resume = this.resume;
    this.resume = null;
    resume?.();
  }

  private finishTurn(): void {
    this.renderStats();
    this.renderTurn();

    if (this.state?.finished) {
      this.showResult();
      return;
    }
    // Still queued turns to replay: the button comes back when they are done.
    this.setSpinActive(isMyTurn(this.room, this.clientId) && this.pending.length === 0);
  }

  private showResult(): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();
    const ranked = state.players
      .map((player, index) => ({ name: player.name, index, total: score(player.stats) }))
      .sort((a, b) => b.total - a.total || a.index - b.index);

    this.resultRows.forEach((text, row) => {
      const entry = ranked[row];
      if (entry === undefined) {
        text.setText('').setVisible(false);
        return;
      }
      text
        .setText(`${row + 1}位  ${entry.name}  ${entry.total}`)
        .setColor(entry.index === mine ? ACCENT_CSS : '#e8f4ff')
        .setVisible(true);
    });

    // A spectator has no total, so there is nothing to record.
    this.bestText.setText(
      mine === null ? '' : `ベスト ${saveBest(this.scene.key, ranked.find((e) => e.index === mine)?.total ?? 0)}`,
    );
    this.setResultActive(true);
  }
```

- [ ] **Step 5: Replace the result panel builder**

Replace `buildResultUi()` with:

```ts
  private buildResultUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, 0.55);
    const panel = this.add
      .rectangle(cx, cy, WIDTH - 80, 420, 0x0b1226, 0.94)
      .setStrokeStyle(2, ACCENT);
    const title = this.add
      .text(cx, cy - 170, 'ゴール！', { ...TEXT_STYLE, fontSize: '34px' })
      .setOrigin(0.5);

    // One row per seat: a four-player ranking is the result now, not one
    // player's six stats.
    this.resultRows = Array.from({ length: SEAT_COUNT }, (_, row) =>
      this.add
        .text(cx, cy - 100 + row * 34, '', { ...TEXT_STYLE, fontSize: '20px' })
        .setOrigin(0.5),
    );

    this.bestText = this.add
      .text(cx, cy + 56, '', { ...TEXT_STYLE, fontSize: '20px', color: DIM })
      .setOrigin(0.5);

    this.resetButton = this.add
      .rectangle(cx, cy + 116, 220, 56, ACCENT)
      .on('pointerdown', () => this.commitReset());
    const resetLabel = this.add
      .text(cx, cy + 116, 'リセット', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.toMenuButton = this.add
      .rectangle(cx, cy + 182, 220, 56, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .on('pointerdown', () => this.scene.start('Menu'));
    const toMenuLabel = this.add
      .text(cx, cy + 182, 'メニューへ', { ...TEXT_STYLE, fontSize: '24px' })
      .setOrigin(0.5);

    this.resultUi = this.add
      .container(0, 0, [
        dim,
        panel,
        title,
        ...this.resultRows,
        this.bestText,
        this.resetButton,
        resetLabel,
        this.toMenuButton,
        toMenuLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }

  private commitReset(): void {
    void commitRoom(resetRoom(this.room), this.room.version).catch((error) => {
      console.warn('reset rejected', error);
    });
  }
```

Then update `setResultActive` to toggle `this.resetButton` where it currently toggles `this.retryButton`:

```ts
  private setResultActive(active: boolean): void {
    this.resultUi.setVisible(active);
    if (active) {
      this.resetButton.setInteractive({ useHandCursor: true });
      this.toMenuButton.setInteractive({ useHandCursor: true });
    } else {
      this.resetButton.disableInteractive();
      this.toMenuButton.disableInteractive();
    }
  }
```

- [ ] **Step 6: Verify it compiles**

Run: `pnpm build`
Expected: PASS. `noUnusedLocals` will catch any leftover reference to the deleted `resultColumns`, `totalText`, `retryButton`, or the old private `tokenCenter` — fix each by removing it.

- [ ] **Step 7: Commit**

```bash
pnpm lint:fix
git add src/scenes/LifeScene.ts
git commit -m "人生ゲーム: play the board from the shared room, not a local run"
```

---

### Task 10: Make the lobby reachable, and play it

The one-line change that turns the feature on, plus the manual pass that proves it.

**Files:**
- Modify: `src/games.ts`

**Interfaces:**
- Consumes: the scene key `'LifeLobby'` (Task 8).
- Produces: nothing.

- [ ] **Step 1: Point the menu card at the lobby**

In `src/games.ts`, in the 人生ゲーム entry, change:

```ts
    sceneKey: 'Life',
```

to:

```ts
    sceneKey: 'LifeLobby',
```

`gameKey` stays `'life'`, and `unreleased: true` stays — the game is still behind `?debug=true`.

- [ ] **Step 2: Run the gates**

Run: `pnpm test && pnpm build && pnpm lint`
Expected: all PASS. `lifeState.test.ts` and `lifeStats.test.ts` are green and were never edited.

- [ ] **Step 3: Two-browser manual pass**

Run `pnpm dev`. Open `/?debug=true` in two different browser **profiles** (not two tabs — two tabs share `localStorage` and so share one client id). Work through every line:

- [ ] Both open the 人生ゲーム card and land on the lobby.
- [ ] Profile A claims P1; profile B's lobby shows P1 as 使用中 within a second.
- [ ] Profile B claims P3; A shows 使用中 on P3, B shows あなた.
- [ ] B taps P3 again to release it, then re-claims it.
- [ ] B claims P2 while holding P3: P3 empties and P2 is theirs (one seat per client).
- [ ] スタート is dim with no seats claimed and live with one.
- [ ] A presses スタート; both devices open the board.
- [ ] Only the current player's ルーレット is amber; the other reads `P3 のばん` and is dim.
- [ ] A spins: both devices show the same roulette number, the same walk, and the same event popup.
- [ ] つぎへ on A does not close B's popup, and B can spin while A's popup is still open.
- [ ] Reload A mid-match: it rejoins its seat, renders the current position **without animating**, and can still take its turn.
- [ ] A third profile opens the game mid-match: it goes straight to the board, reads かんせん中, has a dim ルーレット, and can press the board's リセット.
- [ ] The board's リセット sits clear of the top tile row and of the turn banner at every seat count.
- [ ] リセット from any device returns every device to the lobby with all seats empty.
- [ ] A solo match (one seat, スタート) plays through to the result panel, which shows a single ranked row and a ベスト.
- [ ] The result panel's ranking is ordered by total, with your own row in amber.
- [ ] メニューへ returns to the menu; 青鳥 still plays and its ランキング still loads.
- [ ] Every label renders in DotGothic16, not the fallback font.

Fix anything that fails before committing.

- [ ] **Step 4: Commit**

```bash
git add src/games.ts
git commit -m "人生ゲーム: the menu card opens the lobby"
```

---

### Task 11: Turn on App Check enforcement

The last step, and deliberately last: enforcement is switched on only after evidence that the client is sending valid tokens.

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: the App Check registration from Task 6.
- Produces: nothing.

- [ ] **Step 1: Check the App Check metrics**

In the Firebase console → **App Check → APIs → Cloud Firestore**, look at the request breakdown after the Task 10 manual pass.

Expected: a majority of **verified** requests. If everything reads *unverified*, the client registration is wrong — stop and fix Task 6 rather than enforcing, because enforcing now would break the 青鳥 leaderboard for every visitor.

- [ ] **Step 2: Register a debug token for local dev**

Run `pnpm dev`, open the browser console, and copy the App Check debug token it prints. In the console → **App Check → Apps →** the web app → **Manage debug tokens → Add**, paste it, and name it after the machine.

Without this, local dev cannot write to `rooms/life` once enforcement is on.

- [ ] **Step 3: Enable enforcement**

Firebase console → **App Check → APIs → Cloud Firestore → Enforce.**

- [ ] **Step 4: Verify nothing broke**

- [ ] Reload the deployed app: 青鳥's ランキング still loads.
- [ ] A two-profile 人生ゲーム match still plays through.
- [ ] `pnpm dev` locally can still claim a seat (the debug token from Step 2 is working).

If the leaderboard breaks, unenforce immediately from the same screen and re-check Step 1.

- [ ] **Step 5: Document it**

Add to `README.md`, after the "Leaderboard rollout (one-time)" section:

```markdown
## App Check

`rooms/life` is publicly writable — 人生ゲーム is client-authoritative, and
security rules can bound the room document's shape but cannot tell a legal
move from an invented one. App Check is what bounds *who* may write: it
attests that a request comes from this app, and it is enforced on Cloud
Firestore.

This matters for cost, not for cheating. Firestore has no spend cap, and its
free allowance (50k reads / 20k writes a day) is a cliff rather than a cap. A
four-player match costs about 156 reads and 38 writes, so play is a rounding
error against it; scripted abuse of an open write path would not be.

Local development needs a debug token: `src/firebase.ts` sets
`FIREBASE_APPCHECK_DEBUG_TOKEN` under `import.meta.env.DEV`, which prints a
token to the browser console. Register it under App Check → Apps → Manage
debug tokens, or `pnpm dev` cannot write to `rooms/life`.
```

- [ ] **Step 6: Commit**

```bash
git add README.md
git commit -m "人生ゲーム: document the App Check rollout"
```

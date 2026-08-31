# 人生ゲーム Names, Status and Whose-Event — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players type a name before the match, can open a panel showing every
player's stats, and see whose event a popup belongs to — with each seat owning
a colour that never changes.

**Architecture:** `Room` gains a `names` array parallel to `seats`; every read
of it goes through a total `nameAt` helper, because Firestore rules cannot
inspect list elements. Colours move out of `LifeScene` into `src/ui/playerColors.ts`
and are keyed by **seat** (derived via a new `seatOfPlayer`), so the colour a
player sees in the lobby is the colour their token keeps. The status panel and
the popup header are ordinary Phaser containers in the shape the result panel
already uses.

**Tech Stack:** TypeScript, Phaser 3, Vitest, Firebase (Firestore + App Check),
Biome, pnpm.

**Spec:** `docs/superpowers/specs/2026-08-31-life-names-and-status-design.md`

## Global Constraints

- **Layers.** `src/core/` is pure TypeScript — no Phaser import, no Firebase
  import. `src/scenes/` is glue. `src/firebase.ts` is the only file touching
  the SDK. `src/ui/` is presentation helpers, and may import types from Phaser.
- **TDD, red first.** Write the failing test, run it, watch it fail for the
  right reason, then implement.
- **Every function that reads a Firestore document is total.** It returns a
  fallback rather than throwing, whatever the document holds. `isRenderable`
  in `src/core/life/room.ts` is the model to follow.
- **Never break `src/core/life/state.ts` or `src/core/life/stats.ts`.** Their
  tests must stay green with no edits.
- **Every fixed Japanese string the game draws must be added to `UI_TEXT` in
  `src/core/life/board.ts`.** Phaser paints to canvas and never reflows, so an
  unlisted glyph keeps the fallback font for the session. Typed names cannot be
  preloaded — they go through `ensureGlyphs` + `repaintText` instead.
- **Colours, by seat:** P1 `#ffb347`, P2 `#7ddf8f`, P3 `#8fc7ff`, P4 `#ff8a8a`.
- **Verification per task:** `pnpm test` and `pnpm lint`. Before the PR, also
  `pnpm build`.
- **Branch:** `feat/life-names-and-status`, already created. Commit after every
  task.

---

### Task 1: `names` on the room

**Files:**
- Modify: `src/core/life/room.ts`
- Modify: `firestore.rules:26-56`
- Test: `src/__tests__/lifeRoom.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `Room.names: (string | null)[]` — length `SEAT_COUNT`, parallel to `seats`.
  - `claimSeat(room: Room, seat: number, clientId: string, name: string): Room`
    — note the new fourth parameter.
  - `nameAt(room: Room, seat: number): string | null`

- [ ] **Step 1: Update the test helper for the new `claimSeat` signature**

In `src/__tests__/lifeRoom.test.ts`, replace `lobbyWith` (line 35) with:

```ts
/**
 * A lobby with the given seats already claimed. The name defaults to the seat
 * label, so the tests written before names existed still describe the same
 * rooms.
 */
function lobbyWith(...claims: [number, string, string?][]): Room {
  return claims.reduce(
    (room, [seat, clientId, name]) => claimSeat(room, seat, clientId, name ?? SEAT_LABELS[seat]),
    createRoom(),
  );
}
```

- [ ] **Step 2: Write the failing tests**

Add to `src/__tests__/lifeRoom.test.ts`, inside the existing `describe('claimSeat')`:

```ts
  it('stores the name at the claimed seat', () => {
    expect(claimSeat(createRoom(), 1, 'cid-a', 'ひろ').names).toEqual([null, 'ひろ', null, null]);
  });

  it('moves the name with the client when they claim a second seat', () => {
    const room = claimSeat(lobbyWith([0, 'cid-a', 'ひろ']), 2, 'cid-a', 'ひろ');

    expect(room.names).toEqual([null, null, 'ひろ', null]);
  });
```

Inside the existing `describe('releaseSeat')`:

```ts
  it('clears the name along with the seat', () => {
    expect(releaseSeat(lobbyWith([2, 'cid-a', 'ひろ']), 'cid-a').names).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
```

Inside the existing `describe('startMatch')`:

```ts
  it('names the players from the lobby names, in seat order', () => {
    const room = playing([2, 'cid-c', 'さくら'], [0, 'cid-a', 'ひろ']);

    expect(room.state?.players.map((p) => p.name)).toEqual(['ひろ', 'さくら']);
  });

  it('falls back to the seat label when a name is missing', () => {
    const room = { ...lobbyWith([1, 'cid-b']), names: [null, null, null, null] };

    expect(startMatch(room).state?.players.map((p) => p.name)).toEqual([SEAT_LABELS[1]]);
  });
```

Inside the existing `describe('resetRoom')`:

```ts
  it('clears the names', () => {
    expect(resetRoom(playing([0, 'cid-a', 'ひろ'])).names).toEqual([null, null, null, null]);
  });
```

And a new describe block at the end of the file:

```ts
describe('nameAt', () => {
  it('returns the name held at a seat', () => {
    expect(nameAt(lobbyWith([1, 'cid-a', 'ひろ']), 1)).toBe('ひろ');
  });

  it('is null for an empty seat', () => {
    expect(nameAt(createRoom(), 0)).toBeNull();
  });

  // A document written before names existed still has to read.
  it('is null when the document has no names array at all', () => {
    const room = { ...createRoom(), names: undefined } as unknown as Room;

    expect(nameAt(room, 0)).toBeNull();
  });

  it('is null for a non-string, however rule-legal', () => {
    const room = { ...createRoom(), names: [42, null, null, null] } as unknown as Room;

    expect(nameAt(room, 0)).toBeNull();
  });

  it('is null for an empty string, which would draw as a nameless row', () => {
    expect(nameAt({ ...createRoom(), names: ['', null, null, null] }, 0)).toBeNull();
  });

  // The seat row draws this straight onto the canvas; isRenderable never sees
  // it, because there is no state.players in a lobby.
  it('clamps an over-long name without splitting a surrogate pair', () => {
    const room = { ...createRoom(), names: ['🎩'.repeat(40), null, null, null] };
    const clamped = nameAt(room, 0) ?? '';

    expect([...clamped]).toHaveLength(24);
    expect(clamped.endsWith('🎩')).toBe(true);
  });
});
```

Add `nameAt` to the import block at the top of the file.

- [ ] **Step 3: Run the tests to verify they fail**

Run: `pnpm test lifeRoom`
Expected: FAIL — `nameAt` is not exported, and `claimSeat` takes three arguments.

- [ ] **Step 4: Implement `names` in `src/core/life/room.ts`**

Add the import at the top (next to the existing `./board` import):

```ts
import { trimToCodePoints } from '../leaderboard';
```

Add the field to `Room`, after `seats`:

```ts
  /**
   * Length SEAT_COUNT: the name typed by whoever holds each seat, or null.
   * Parallel to `seats` rather than folded into it, because the rules can
   * bound a list's length either way but can never inspect its elements —
   * the object form would buy no validation and cost every seat helper.
   */
  names: (string | null)[];
```

Add it to `createRoom`:

```ts
    names: Array.from({ length: SEAT_COUNT }, () => null),
```

Add these two functions above `claimSeat`:

```ts
/**
 * The name held at `seat`, or null.
 *
 * Total and defensive for the same reason `isRenderable` is: `names` is lobby
 * data, and `isRenderable` validates `state.players` — which does not exist
 * yet in a lobby. So the seat row would otherwise draw whatever a rule-legal
 * write put there, and a document written before `names` existed would have
 * no array at all. Clamped to MAX_TEXT_LENGTH, the same bound `isRenderable`
 * puts on `player.name`; the modal's own `sanitizeName` stops at ten code
 * points, so this only ever binds on a name that did not come from the modal.
 */
export function nameAt(room: Room, seat: number): string | null {
  const names = (room as { names?: unknown }).names;
  if (!Array.isArray(names)) return null;

  const name = names[seat];
  if (typeof name !== 'string') return null;

  const clamped = trimToCodePoints(name, MAX_TEXT_LENGTH);
  return clamped.length === 0 ? null : clamped;
}

/** `room.names` as a clean length-SEAT_COUNT array, whatever the document held. */
function nameSlots(room: Room): (string | null)[] {
  return Array.from({ length: SEAT_COUNT }, (_, seat) => nameAt(room, seat));
}
```

`MAX_TEXT_LENGTH` is already declared further down the file, next to
`isRenderable`. Move that declaration (and its comment) up so it precedes
`nameAt`, and extend its comment's first sentence to read:

```ts
/**
 * The longest free-text string `nameAt` and `isRenderable` accept: a player's
 * name (ten code points out of the modal) or an event's label (the longest of
 * the board's own is 8 characters). Bounded so neither can be used to blow up
 * ...
 */
```

Change `claimSeat` to take and store the name:

```ts
export function claimSeat(room: Room, seat: number, clientId: string, name: string): Room {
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
    // Reads the *old* seats to decide which name is being vacated, so a
    // client moving seats takes their name with them rather than leaving a
    // copy behind on the seat they left.
    names: nameSlots(room).map((current, index) => {
      if (index === seat) return name;
      return room.seats[index] === clientId ? null : current;
    }),
  };
}
```

Change `releaseSeat` the same way:

```ts
  return {
    ...room,
    seats: room.seats.map((current) => (current === clientId ? null : current)),
    names: nameSlots(room).map((current, index) =>
      room.seats[index] === clientId ? null : current,
    ),
  };
```

Change `startMatch`'s `createLife` call:

```ts
    state: createLife(claimed.map((entry) => nameAt(room, entry.seat) ?? SEAT_LABELS[entry.seat])),
```

and extend the comment above `startMatch` so it reads:

```ts
/**
 * Opens the match.
 *
 * Claimed seats produce both arrays in seat order, so a P1 + P3 room yields
 * two players holding those seats' names. The `SEAT_LABELS` fallback is not
 * dead code: a document written before names existed, or a hand-edited one,
 * has to degrade to `P3` rather than produce a player the board cannot draw.
 * `owners` is the whole bridge between seats and players: it lives here so
 * the reducer never learns that seats exist.
 */
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test lifeRoom`
Expected: PASS, including every pre-existing test in the file.

- [ ] **Step 6: Add `names` to the security rules**

In `firestore.rules`, inside `isValidRoom()`, change the two key checks and add
the size bound:

```
      return request.resource.data.keys().hasOnly(
               ['phase', 'seats', 'names', 'owners', 'state', 'version'])
          && request.resource.data.keys().hasAll(
               ['phase', 'seats', 'names', 'owners', 'state', 'version'])
          && request.resource.data.phase in ['lobby', 'playing']
          && request.resource.data.seats is list
          && request.resource.data.seats.size() == 4
          // Bounded exactly as `seats` is, and with the same limit: rules
          // cannot look inside a list, which is why room.ts's `nameAt` exists
          // as a second, client-side layer.
          && request.resource.data.names is list
          && request.resource.data.names.size() == 4
```

Note in the PR description that this rejects writes from the previously
deployed client — a lobby in flight at deploy time needs a reload.

- [ ] **Step 7: Run the full suite and lint**

Run: `pnpm test && pnpm lint`
Expected: all green.

- [ ] **Step 8: Commit**

```bash
git add src/core/life/room.ts src/__tests__/lifeRoom.test.ts firestore.rules
git commit -m "人生ゲーム: carry each seat's name in the room"
```

---

### Task 2: `seatOfPlayer`

**Files:**
- Modify: `src/core/life/room.ts`
- Test: `src/__tests__/lifeRoom.test.ts`

**Interfaces:**
- Consumes: `Room` from Task 1.
- Produces: `seatOfPlayer(room: Room, playerIndex: number): number | null`

- [ ] **Step 1: Write the failing tests**

Add a new describe block at the end of `src/__tests__/lifeRoom.test.ts`:

```ts
describe('seatOfPlayer', () => {
  // The point of the whole helper: player 1 of a P1+P3 room is in seat 2, so
  // their colour is P3's, not the second colour in the list.
  it('maps a player index back to the seat it came from', () => {
    const room = playing([2, 'cid-c'], [0, 'cid-a']);

    expect(seatOfPlayer(room, 0)).toBe(0);
    expect(seatOfPlayer(room, 1)).toBe(2);
  });

  it('is null for a player index nobody occupies', () => {
    expect(seatOfPlayer(playing([0, 'cid-a']), 3)).toBeNull();
  });

  // Callers fall back to the player index, so a malformed room draws in the
  // wrong colour rather than crashing the board for everyone.
  it('is null when owners names a client no seat holds', () => {
    const room = { ...playing([0, 'cid-a']), owners: ['cid-ghost'] };

    expect(seatOfPlayer(room, 0)).toBeNull();
  });

  it('is null when seats is not an array at all', () => {
    const room = { ...playing([0, 'cid-a']), seats: undefined } as unknown as Room;

    expect(seatOfPlayer(room, 0)).toBeNull();
  });
});
```

Add `seatOfPlayer` to the import block at the top of the file.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test lifeRoom`
Expected: FAIL — `seatOfPlayer` is not exported.

- [ ] **Step 3: Implement it**

In `src/core/life/room.ts`, add below `playerIndexOf`:

```ts
/**
 * The seat player `playerIndex` came from, or null.
 *
 * The inverse of `playerIndexOf`, and the whole basis of per-seat colour:
 * `startMatch` spreads `...room`, so `seats` survives the match and player i's
 * seat is derivable without storing it twice. Total like everything else that
 * reads a snapshot — a room whose `owners` and `seats` disagree returns null,
 * and callers fall back to the player index, so the worst case is a wrong
 * colour rather than a crash inside a render.
 */
export function seatOfPlayer(room: Room, playerIndex: number): number | null {
  const clientId = room.owners[playerIndex];
  if (typeof clientId !== 'string') return null;
  if (!Array.isArray(room.seats)) return null;

  const seat = room.seats.indexOf(clientId);
  return seat === -1 ? null : seat;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test lifeRoom && pnpm lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/life/room.ts src/__tests__/lifeRoom.test.ts
git commit -m "人生ゲーム: derive a player's seat from the room"
```

---

### Task 3: Seat colours

**Files:**
- Create: `src/ui/playerColors.ts`
- Create: `src/__tests__/playerColors.test.ts`
- Modify: `src/scenes/LifeScene.ts` (delete `TOKEN_COLORS`, colour tokens in
  `syncTokens`, colour the result rows)

**Interfaces:**
- Consumes: `seatOfPlayer` from Task 2.
- Produces:
  - `PLAYER_COLORS: number[]` — Phaser fill colours, indexed by seat.
  - `PLAYER_COLORS_CSS: string[]` — the same colours as CSS strings, for text.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/playerColors.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import { SEAT_COUNT } from '../core/life/room';
import { PLAYER_COLORS, PLAYER_COLORS_CSS } from '../ui/playerColors';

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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test playerColors`
Expected: FAIL — cannot resolve `../ui/playerColors`.

- [ ] **Step 3: Create the module**

Create `src/ui/playerColors.ts`:

```ts
// One colour per *seat*, and that is the whole point of the file.
//
// These four lived in LifeScene keyed by player index, which meant a P1 + P3
// room drew P3 in P2's green: the colour a player picked in the lobby was not
// the colour their token kept. Keyed by seat, P1 is orange and P4 is red in
// the lobby row, on the board, in the status panel, on the event popup and in
// the result — everywhere a player is named.
//
// No imports, deliberately: presentation that both scenes and the lobby share
// has no business depending on the model.

export const PLAYER_COLORS_CSS = ['#ffb347', '#7ddf8f', '#8fc7ff', '#ff8a8a'];

/** The same colours Phaser wants for a shape's fill. Derived, so they cannot drift. */
export const PLAYER_COLORS = PLAYER_COLORS_CSS.map((css) => Number.parseInt(css.slice(1), 16));
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm test playerColors`
Expected: PASS.

- [ ] **Step 5: Use seat colours in `LifeScene`**

In `src/scenes/LifeScene.ts`:

1. Add to the imports from `../core/life/room`: `seatOfPlayer`. Add a new
   import: `import { PLAYER_COLORS, PLAYER_COLORS_CSS } from '../ui/playerColors';`
2. Delete the `TOKEN_COLORS` constant and its comment.
3. In `create()`, the token construction becomes
   `this.add.circle(start.x, start.y, TOKEN_RADIUS, PLAYER_COLORS[player])` —
   a placeholder fill, since the seat is not known until a room arrives.
4. Replace the body of `syncTokens`'s `forEach` with:

```ts
    state.players.forEach((player, index) => {
      const { x, y } = tokenCenter(player.position, index);
      // Coloured here rather than at construction: a token's colour belongs to
      // the seat its player claimed, which is not known until a room arrives.
      this.tokens[index]
        .setFillStyle(PLAYER_COLORS[seatOfPlayer(this.room, index) ?? index])
        .setPosition(x, y)
        .setVisible(true);
    });
```

5. In `showResult`, replace the `setColor` call so each row carries its
   player's colour, and mark your own row by name rather than by accent:

```ts
      // repaintText, not setText: the name is typed at runtime, so its font
      // subset may have landed only after an earlier draw — see Task 6's
      // ensureGlyphs wiring and ui/fontReady.ts.
      repaintText(
        text,
        `${row + 1}位  ${entry.name}  ${entry.total}${entry.index === mine ? '（あなた）' : ''}`,
      );
      text
        .setColor(PLAYER_COLORS_CSS[seatOfPlayer(this.room, entry.index) ?? entry.index])
        .setVisible(true);
```

Add `repaintText` to the imports: `import { repaintText } from '../ui/fontReady';`

6. In `src/core/life/board.ts`, append `'（）'` to the multiplayer line of
   `UI_TEXT`, so the new marker's brackets are preloaded:

```ts
  'プレイヤーをえらぶスタートリセット空使用中のばんかんせん中位せつぞくできません（）' +
```

- [ ] **Step 6: Run the suite and lint**

Run: `pnpm test && pnpm lint`
Expected: all green. (`ACCENT_CSS` may now be unused in `showResult` but is
still used by `rouletteText`; do not delete it.)

- [ ] **Step 7: Commit**

```bash
git add src/ui/playerColors.ts src/__tests__/playerColors.test.ts src/scenes/LifeScene.ts src/core/life/board.ts
git commit -m "人生ゲーム: give every seat its own colour"
```

---

### Task 4: A reusable name prompt, and remembering the last name

**Files:**
- Create: `src/core/playerName.ts`
- Create: `src/__tests__/playerName.test.ts`
- Modify: `src/ui/nameInput.ts`
- Modify: `src/ui/fontReady.ts`
- Create: `src/__tests__/fontReady.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `promptName(options?: { label?: string; value?: string }): Promise<string | null>`
    — the existing no-argument call must keep working unchanged.
  - `loadPlayerName(): string` / `savePlayerName(name: string): void`
  - `repaintText(target: Phaser.GameObjects.Text, value: string): void`

- [ ] **Step 1: Write the failing test for the stored name**

Create `src/__tests__/playerName.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadPlayerName, savePlayerName } from '../core/playerName';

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

describe('playerName', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('offers back the name that was saved', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    savePlayerName('ひろ');

    expect(loadPlayerName()).toBe('ひろ');
  });

  it('is empty before anything is saved', () => {
    vi.stubGlobal('localStorage', memoryStorage());

    expect(loadPlayerName()).toBe('');
  });

  // Safari private mode throws on write. Losing the convenience costs a
  // player one retype; a throw would cost them the seat.
  it('survives storage that throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });

    expect(() => savePlayerName('ひろ')).not.toThrow();
    expect(loadPlayerName()).toBe('');
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test playerName`
Expected: FAIL — cannot resolve `../core/playerName`.

- [ ] **Step 3: Implement it**

Create `src/core/playerName.ts`:

```ts
// The name this browser last played under, so a returning player picks a seat
// with one tap instead of retyping.
//
// Storage is guarded the way core/clientId.ts guards its own: Safari private
// mode throws on write, and losing this costs a retype and nothing more.

const KEY = 'aoharu:life:name';

/** The remembered name, or '' when there is none. */
export function loadPlayerName(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // Unwritable storage: the player retypes next time.
  }
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm test playerName`
Expected: PASS.

- [ ] **Step 5: Give `promptName` a label and an initial value**

In `src/ui/nameInput.ts`:

```ts
export interface NamePromptOptions {
  /** The line above the field. */
  label?: string;
  /** What the field starts with — e.g. the name this player used last time. */
  value?: string;
}

/**
 * Shows a modal name-entry form over the canvas. Resolves with the sanitized
 * name, or null if the player cancels. IME-friendly: it is a real <input>.
 */
export function promptName(options: NamePromptOptions = {}): Promise<string | null> {
```

Inside, change the label's text and prefill the field:

```ts
    label.textContent = options.label ?? 'ランキング入り！なまえを入力';
```

```ts
    input.value = clampFieldValue(options.value ?? '');
```

(place the `input.value` line immediately after `input.style.cssText = ...`)

and replace the standalone `ok.style.opacity = '0.4';` line with a call to the
handler that already knows the rule, so a prefilled field arrives with とうろく
already enabled:

```ts
    // Not a hardcoded disabled state any more: the field can arrive prefilled
    // with a remembered name, which is immediately submittable.
    syncField();
```

Leave `ok.disabled = true;` where it is — `syncField()` corrects it.

- [ ] **Step 6: Write the failing test for `repaintText`**

Create `src/__tests__/fontReady.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';

import { repaintText } from '../ui/fontReady';

/** The two methods repaintText touches, recording what it was told to draw. */
function fakeText(initial: string) {
  return {
    text: initial,
    painted: [] as string[],
    setText(value: string) {
      this.text = value;
      this.painted.push(value);
      return this;
    },
  };
}

describe('repaintText', () => {
  it('draws a new string', () => {
    const target = fakeText('');

    repaintText(target as never, 'ひろ');

    expect(target.text).toBe('ひろ');
  });

  // The reason the helper exists: Phaser's setText returns early on an
  // unchanged string, so a re-render after ensureGlyphs resolves would paint
  // nothing and leave the name in the fallback font for the whole session.
  it('repaints an unchanged string by clearing it first', () => {
    const target = fakeText('ひろ');

    repaintText(target as never, 'ひろ');

    expect(target.painted).toEqual(['', 'ひろ']);
  });
});
```

- [ ] **Step 7: Run it to verify it fails**

Run: `pnpm test fontReady`
Expected: FAIL — `repaintText` is not exported.

- [ ] **Step 8: Implement `repaintText`**

Add to `src/ui/fontReady.ts`, with the type-only Phaser import at the top
(`import type Phaser from 'phaser';` — erased at build time, so this file
still pulls nothing into the bundle):

```ts
/**
 * Sets `value` on `target`, forcing a repaint even when the string has not
 * changed.
 *
 * Phaser's `setText` returns early on an unchanged string, so re-rendering a
 * name after `ensureGlyphs` resolves would paint nothing — and the name would
 * keep the fallback font for the whole session, which is the exact failure
 * `ensureGlyphs` exists to fix. Every text that draws a *typed* name goes
 * through here; fixed labels are covered by main.ts's preload and do not need
 * it.
 */
export function repaintText(target: Phaser.GameObjects.Text, value: string): void {
  if (target.text === value) target.setText('');
  target.setText(value);
}
```

- [ ] **Step 9: Run the suite and lint**

Run: `pnpm test && pnpm lint`
Expected: all green — including `rewardOverlay.test.ts` and
`rankingFlow.test.ts`, which call `promptName()` with no arguments.

- [ ] **Step 10: Commit**

```bash
git add src/core/playerName.ts src/__tests__/playerName.test.ts src/ui/nameInput.ts src/ui/fontReady.ts src/__tests__/fontReady.test.ts
git commit -m "人生ゲーム: a reusable name prompt, and a remembered name"
```

---

### Task 5: The lobby asks for a name

**Files:**
- Modify: `src/scenes/LifeLobbyScene.ts`
- Modify: `src/core/life/board.ts` (`UI_TEXT`)

**Interfaces:**
- Consumes: `claimSeat` (4-arg) and `nameAt` from Task 1; `PLAYER_COLORS_CSS`
  from Task 3; `promptName`, `loadPlayerName`, `savePlayerName`, `repaintText`
  from Task 4.
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Add the name row and seat colour to the lobby**

(No `UI_TEXT` change here: the prompt is an HTML `<input>` in a DOM overlay,
which reflows when a font lands, and its label is already in `main.ts`'s
sample string. Only canvas text needs preloading.)

In `src/scenes/LifeLobbyScene.ts`:

1. Extend the `../core/life/room` import with `nameAt`, and add:

```ts
import { loadPlayerName, savePlayerName } from '../core/playerName';
import { ensureGlyphs, repaintText } from '../ui/fontReady';
import { promptName } from '../ui/nameInput';
import { PLAYER_COLORS_CSS } from '../ui/playerColors';
```

2. Add two fields next to the existing ones:

```ts
  private seatNames!: Phaser.GameObjects.Text[];
  /**
   * Bumped once per `create()`, never reset — Phaser reuses the scene
   * instance across `scene.start`, so a name prompt still open when the
   * player leaves and comes back would resolve into a *different* visit with
   * `leaving` already reset to false. Comparing generations across the await
   * is the only thing that can tell the two apart. Same reasoning as
   * LifeScene's own field.
   */
  private generation = 0;
```

and in `create()`, after `this.leaving = false;`:

```ts
    // Incremented, not reset — see the field's own comment for why.
    this.generation += 1;
```

3. In `buildSeats`, colour the seat label and add the name text. The label
   becomes:

```ts
      this.add
        .text(WIDTH / 2 - SEAT_WIDTH / 2 + 22, y, SEAT_LABELS[seat], {
          ...TEXT_STYLE,
          fontSize: '24px',
          color: PLAYER_COLORS_CSS[seat],
        })
        .setOrigin(0, 0.5);
```

and add, before the `seatStates.push(...)` call:

```ts
      this.seatNames.push(
        this.add
          .text(WIDTH / 2, y, '', { ...TEXT_STYLE, fontSize: '19px' })
          .setOrigin(0.5),
      );
```

with `this.seatNames = [];` alongside the other two initialisers at the top of
`buildSeats`.

4. In `render()`, inside the seat loop, draw the name:

```ts
      // repaintText, not setText: a name arrives at runtime, so its
      // DotGothic16 subset may still be loading — see onRoom's ensureGlyphs.
      repaintText(this.seatNames[seat], nameAt(this.room, seat) ?? '');
      this.seatNames[seat].setColor(mine ? ACCENT_CSS : '#e8f4ff');
```

- [ ] **Step 2: Prompt for a name on claiming a seat**

Replace `toggleSeat` with:

```ts
  private async toggleSeat(seat: number): Promise<void> {
    // Releasing your own seat asks nothing.
    if (seatOf(this.room, this.clientId) === seat) {
      this.commit(releaseSeat(this.room, this.clientId));
      return;
    }

    const generation = this.generation;
    const name = await promptName({ label: 'なまえを入力', value: loadPlayerName() });
    if (name === null) return;
    // The prompt is modal but the room is not: a snapshot can have started the
    // match, or another scene visit can have begun, while it was open.
    if (generation !== this.generation || this.leaving) return;

    savePlayerName(name);
    // Built from `this.room` as it is *now*, not from a room captured before
    // the prompt opened — a stale version would fail commitRoom's guard and
    // the claim would vanish with nothing on screen to explain it. If someone
    // took the seat meanwhile, claimSeat returns the room unchanged and the
    // next snapshot shows the player why.
    this.commit(claimSeat(this.room, seat, this.clientId, name));
  }
```

and change the seat button's handler to `() => void this.toggleSeat(seat)`.

- [ ] **Step 3: Load the name glyphs before they are drawn**

In `onRoom`, after `this.room = room ?? createRoom();` and before the
`phase === 'playing'` check, add:

```ts
    // Names are typed at runtime, so their DotGothic16 subsets cannot be
    // preloaded from main.ts's fixed sample — and canvas text never reflows
    // when a font lands late. Load, then repaint through render().
    const generation = this.generation;
    const glyphs = this.room.names?.join('') ?? '';
    void ensureGlyphs(glyphs).then(() => {
      if (generation !== this.generation || this.leaving) return;
      this.render();
    });
```

- [ ] **Step 4: Verify by hand**

Run: `pnpm dev`, open `http://localhost:5173/?debug=true`, and pick 人生ゲーム.

Check:
- Tapping an empty seat opens the modal titled なまえを入力; とうろく claims the
  seat and the name appears in the row.
- The `P1`–`P4` labels are orange / green / blue / red.
- キャンセル claims nothing.
- Tapping your own seat releases it, with no prompt, and clears the name.
- Reloading and tapping a seat again offers the previous name prefilled.
- スタート names the players by what was typed (visible in the turn banner).

- [ ] **Step 5: Run the suite and lint**

Run: `pnpm test && pnpm lint`
Expected: all green.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/LifeLobbyScene.ts
git commit -m "人生ゲーム: name yourself when you take a seat"
```

---

### Task 6: The event popup says whose event it is

**Files:**
- Modify: `src/scenes/LifeScene.ts`
- Modify: `src/core/life/board.ts` (`UI_TEXT`)
- Create: `src/__tests__/lifeStatus.test.ts`

**Interfaces:**
- Consumes: `seatOfPlayer` from Task 2, `PLAYER_COLORS_CSS` from Task 3,
  `repaintText` from Task 4.
- Produces: `LifeScene.prototype['eventOwnerText'](state: LifeState, player: number): string`
  — used by Task 7's test file as well.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/lifeStatus.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';

import type { Room } from '../core/life/room';
import type { LifeState, Player } from '../core/life/state';
import { START_STATS } from '../core/life/stats';

// LifeScene is scene glue, but which name the popup header carries is pure
// enough to exercise directly: call the prototype method against a stand-in.
vi.mock('phaser', () => ({ default: { Scene: class {} } }));
vi.mock('../firebase', () => ({ commitRoom: vi.fn(), subscribeRoom: vi.fn() }));
vi.mock('../core/highScore', () => ({ saveBest: (_key: string, total: number) => total }));

const { LifeScene } = await import('../scenes/LifeScene');

function player(name: string): Player {
  return { id: name, name, position: 0, stats: START_STATS, goal: false };
}

/** A room mid-match, with `owners` seated in the given seats. */
function room(seated: [number, string][]): Room {
  const seats: (string | null)[] = [null, null, null, null];
  for (const [seat, clientId] of seated) seats[seat] = clientId;

  return {
    phase: 'playing',
    seats,
    names: [null, null, null, null],
    owners: seated.map(([, clientId]) => clientId),
    state: null,
    version: 1,
  };
}

function stateOf(...players: Player[]): LifeState {
  return { players, turn: 0, last: null, finished: false };
}

/** A stand-in for the parts of LifeScene that eventOwnerText touches. */
function fakeScene(clientId: string) {
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    clientId,
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    eventOwnerText: LifeScene.prototype['eventOwnerText'],
  };
}

describe('eventOwnerText', () => {
  it('names the acting player for everyone else', () => {
    const scene = fakeScene('cid-a');

    expect(scene.eventOwnerText(stateOf(player('ひろ'), player('さくら')), 1)).toBe(
      'さくら のイベント',
    );
  });

  // The popup covers the turn banner, so this line is the only thing telling
  // a player the event is theirs.
  it('says あなた for your own event', () => {
    const scene = fakeScene('cid-a');

    expect(scene.eventOwnerText(stateOf(player('ひろ'), player('さくら')), 0)).toBe(
      'あなたのイベント',
    );
  });

  it('names every player for a spectator', () => {
    const scene = fakeScene('cid-watcher');

    expect(scene.eventOwnerText(stateOf(player('ひろ'), player('さくら')), 0)).toBe(
      'ひろ のイベント',
    );
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm test lifeStatus`
Expected: FAIL — `eventOwnerText` is not a function.

- [ ] **Step 3: Implement the header**

In `src/scenes/LifeScene.ts`:

1. Add a field next to `eventLabel`:

```ts
  private eventOwner!: Phaser.GameObjects.Text;
```

2. In `buildEventUi`, create it above the icon and add it to the container's
   child list (immediately after `panel`):

```ts
    this.eventOwner = this.add
      .text(cx, cy - 150, '', { ...TEXT_STYLE, fontSize: '18px' })
      .setOrigin(0.5);
```

3. Add the method, next to `renderEffects`:

```ts
  /**
   * The popup's header: whose event this is.
   *
   * The popup covers the turn banner, so without this line a player watching
   * four tokens has nothing telling them whether the 💀 they are reading
   * happened to them.
   */
  private eventOwnerText(state: LifeState, player: number): string {
    if (player === this.myPlayerIndex()) return 'あなたのイベント';
    return `${state.players[player].name} のイベント`;
  }
```

4. In `reveal`, after the `log.event === null` early return and next to the
   `eventIcon` line:

```ts
    // repaintText: the name is typed at runtime, so its font subset may have
    // landed only after an earlier draw — see ui/fontReady.ts.
    repaintText(this.eventOwner, this.eventOwnerText(state, log.player));
    this.eventOwner.setColor(
      PLAYER_COLORS_CSS[seatOfPlayer(this.room, log.player) ?? log.player],
    );
```

5. Extend `UI_TEXT` in `src/core/life/board.ts`:

```ts
  // The event popup's whose-event header.
  'のイベント' +
```

- [ ] **Step 4: Load the players' name glyphs in `LifeScene` too**

The lobby kicks off `ensureGlyphs` before starting this scene, but the load is
in flight, not finished — a spectator landing straight in a running match would
otherwise draw every name in the fallback font for the session. Wire the same
pair here.

In `renderTurn`, draw the banner through `repaintText`:

```ts
    repaintText(
      this.turnText,
      playerIndexOf(this.room, this.clientId) === state.turn
        ? 'あなたのばん'
        : `${state.players[state.turn].name} のばん`,
    );
```

(the `'かんせん中'` branch above it is a fixed string and stays `setText`.)

In `onRoom`, immediately after `this.halted = false;`:

```ts
    // Names are typed at runtime, so their DotGothic16 subsets cannot come
    // from main.ts's fixed sample — and canvas text never reflows when a font
    // lands late. Kick the load once and repaint the banner when it resolves;
    // the popup header, the status panel and the result rows are all drawn
    // later, by which time the subset is in.
    const generation = this.generation;
    void ensureGlyphs(state.players.map((p) => p.name).join('')).then(() => {
      if (generation !== this.generation || this.leaving || this.halted) return;
      this.renderTurn();
    });
```

Add the import: `import { ensureGlyphs, repaintText } from '../ui/fontReady';`

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test lifeStatus && pnpm lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/scenes/LifeScene.ts src/core/life/board.ts src/__tests__/lifeStatus.test.ts
git commit -m "人生ゲーム: say whose event the popup is showing"
```

---

### Task 7: The status panel

**Files:**
- Modify: `src/scenes/LifeScene.ts`
- Modify: `src/core/life/board.ts` (`UI_TEXT`)
- Test: `src/__tests__/lifeStatus.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 2, 3, 4 and 6.
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Write the failing tests**

Add to `src/__tests__/lifeStatus.test.ts`. First a text stand-in and a scene
factory, below the existing helpers:

```ts
/** The three methods renderStatus calls on a Phaser text object. */
function fakeText() {
  return {
    value: '',
    color: '',
    visible: false,
    setText(value: string) {
      this.value = value;
      return this;
    },
    setColor(color: string) {
      this.color = color;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

/** A stand-in for the parts of LifeScene that renderStatus touches. */
function fakeStatusScene(state: LifeState, clientId: string) {
  return {
    room: room([
      [0, 'cid-a'],
      [2, 'cid-c'],
    ]),
    state,
    clientId,
    statusRows: Array.from({ length: 4 }, () => ({
      name: fakeText(),
      lines: [fakeText(), fakeText()],
    })),
    myPlayerIndex: LifeScene.prototype['myPlayerIndex'],
    renderStatus: LifeScene.prototype['renderStatus'],
  };
}
```

Then the tests:

```ts
describe('renderStatus', () => {
  it('fills one row per player and hides the rest', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows.map((row) => row.name.visible)).toEqual([true, true, false, false]);
    expect(scene.statusRows[3].name.value).toBe('');
    expect(scene.statusRows[3].lines[0].visible).toBe(false);
  });

  it('draws all six stats, three to a line, in STAT_KEYS order', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows[0].lines[0].value).toBe('お金 100  賢さ 0  美容 0');
    expect(scene.statusRows[0].lines[1].value).toBe('芸術 0  運動 0  ストレス 0');
  });

  it('marks whose turn it is and which row is yours', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-c');

    scene.renderStatus();

    // cid-c owns player 1; player 0 holds the turn.
    expect(scene.statusRows[0].name.value).toBe('▶ ひろ');
    expect(scene.statusRows[1].name.value).toBe('さくら（あなた）');
  });

  // The whole reason colour is keyed by seat: player 1 sits in seat 2, so
  // their row is P3's blue, not the second colour in the list.
  it('colours each row by the seat its player claimed', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-a');

    scene.renderStatus();

    expect(scene.statusRows[0].name.color).toBe('#ffb347');
    expect(scene.statusRows[1].name.color).toBe('#8fc7ff');
  });

  it('marks nobody as あなた for a spectator', () => {
    const scene = fakeStatusScene(stateOf(player('ひろ'), player('さくら')), 'cid-watcher');

    scene.renderStatus();

    expect(scene.statusRows.map((row) => row.name.value)).toEqual(['▶ ひろ', 'さくら', '', '']);
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `pnpm test lifeStatus`
Expected: FAIL — `renderStatus` is not a function.

- [ ] **Step 3: Add the panel's constants and fields**

In `src/scenes/LifeScene.ts`, add next to the other layout constants:

```ts
/**
 * ステータス, in the band between the board's bottom edge (704) and the
 * ルーレット button (802). Safe-area clearance lives in-scene, so this is an
 * absolute y like the rest.
 */
const STATUS_BUTTON_Y = 756;
/** Vertical pitch of one player's block in the status panel. */
const STATUS_ROW_HEIGHT = 76;
```

and the fields, next to `resultUi`:

```ts
  private statusUi!: Phaser.GameObjects.Container;
  private statusRows!: { name: Phaser.GameObjects.Text; lines: Phaser.GameObjects.Text[] }[];
  private statusButton!: Phaser.GameObjects.Rectangle;
  private closeStatusButton!: Phaser.GameObjects.Rectangle;
```

- [ ] **Step 4: Build the button and the panel**

In `create()`, replace `this.buildEventUi(); this.buildResultUi();` with:

```ts
    this.buildEventUi();
    this.buildResultUi();
    // Before anything can call refreshBoardButtons, which reads statusUi.
    this.buildStatusUi();
```

and add the button itself, immediately after the メニューへ block:

```ts
    // Needs no network, so it stays live offline and under `halted`: a player
    // frozen on an error banner can still read the stats they had.
    this.statusButton = this.add
      .rectangle(WIDTH / 2, STATUS_BUTTON_Y, 180, 44, 0x0b1226)
      .setStrokeStyle(2, 0x9fb4d8)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.setStatusActive(true));
    this.add
      .text(WIDTH / 2, STATUS_BUTTON_Y, 'ステータス', { ...TEXT_STYLE, fontSize: '19px' })
      .setOrigin(0.5);
```

Add the builder next to `buildResultUi`:

```ts
  /**
   * Everyone's stats, on demand.
   *
   * One block per seat, built once and hidden when unused — the same shape as
   * the result panel, for the same reason: the row count is fixed, so the
   * objects can be. Nothing here writes to the room, so the panel works
   * offline.
   */
  private buildStatusUi(): void {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;

    const dim = this.add.rectangle(cx, cy, WIDTH, HEIGHT, 0x06121f, 0.55);
    const panel = this.add
      .rectangle(cx, cy, WIDTH - 60, 470, 0x0b1226, 0.94)
      .setStrokeStyle(2, ACCENT);
    const title = this.add
      .text(cx, cy - 205, 'ステータス', { ...TEXT_STYLE, fontSize: '28px' })
      .setOrigin(0.5);

    this.statusRows = Array.from({ length: SEAT_COUNT }, (_, row) => {
      const top = cy - 155 + row * STATUS_ROW_HEIGHT;
      return {
        name: this.add.text(cx, top, '', { ...TEXT_STYLE, fontSize: '19px' }).setOrigin(0.5),
        lines: [0, 1].map((line) =>
          this.add
            .text(cx, top + 26 + line * 22, '', { ...TEXT_STYLE, fontSize: '15px', color: DIM })
            .setOrigin(0.5),
        ),
      };
    });

    this.closeStatusButton = this.add
      .rectangle(cx, cy + 190, 220, 52, ACCENT)
      .on('pointerdown', () => this.setStatusActive(false));
    const closeLabel = this.add
      .text(cx, cy + 190, 'とじる', { ...TEXT_STYLE, fontSize: '24px', color: '#06121f' })
      .setOrigin(0.5);

    this.statusUi = this.add
      .container(0, 0, [
        dim,
        panel,
        title,
        ...this.statusRows.flatMap((row) => [row.name, ...row.lines]),
        this.closeStatusButton,
        closeLabel,
      ])
      .setDepth(20)
      .setVisible(false);
  }
```

- [ ] **Step 5: Render the panel**

Add next to `renderStats`:

```ts
  /**
   * Everyone's six stats, from the state currently on screen.
   *
   * Reads `this.state`, the trailing snapshot being drawn, not `this.room`,
   * the newest one — the same reasoning as `renderStats`: during a queued
   * replay the two are different documents, and mixing them is what let the
   * banner and the name contradict each other.
   */
  private renderStatus(): void {
    const state = this.state;
    if (state === null) return;

    const mine = this.myPlayerIndex();

    this.statusRows.forEach((row, index) => {
      const player = state.players[index];
      if (player === undefined) {
        row.name.setText('').setVisible(false);
        for (const line of row.lines) line.setText('').setVisible(false);
        return;
      }

      const turn = index === state.turn ? '▶ ' : '';
      const you = index === mine ? '（あなた）' : '';
      row.name
        .setText(`${turn}${player.name}${you}`)
        .setColor(PLAYER_COLORS_CSS[seatOfPlayer(this.room, index) ?? index])
        .setVisible(true);

      row.lines.forEach((line, half) => {
        const keys = STAT_KEYS.slice(half * 3, half * 3 + 3);
        line
          .setText(keys.map((key) => `${STAT_LABELS[key]} ${player.stats[key]}`).join('  '))
          .setVisible(true);
      });
    });
  }
```

Note `setText` here, not `repaintText`: the panel is rebuilt on every open, so
the string changes anyway — except when reopened unchanged, which is covered
by `setStatusActive` calling `renderStatus` before the container is shown, at
which point the font has long since loaded.

- [ ] **Step 6: Wire the panel's visibility and keep it fresh**

Add next to `setResultActive`:

```ts
  private setStatusActive(active: boolean): void {
    // Filled before it is shown, never while hidden: the panel is the only
    // consumer of this render.
    if (active) this.renderStatus();
    this.statusUi.setVisible(active);
    if (active) this.closeStatusButton.setInteractive({ useHandCursor: true });
    else this.closeStatusButton.disableInteractive();
    this.refreshBoardButtons();
  }
```

Rename `refreshBoardReset` to `refreshBoardButtons` (updating its two callers
in `setEventActive` and `setResultActive`) and extend it:

```ts
  /**
   * boardResetButton and ステータス both sit outside every popup, and no
   * popup's dim rectangle is interactive — so without this, a stray tap in
   * either corner reaches straight through the overlay covering it and, in
   * リセット's case, resets the match for all four players. Both stay live
   * everywhere else, including offline: see `onError`, リセット is the only
   * escape once a snapshot stops arriving, and closing a popup (つぎへ works
   * regardless of connectivity) re-enables them here.
   */
  private refreshBoardButtons(): void {
    const covered = this.eventUi.visible || this.resultUi.visible || this.statusUi.visible;
    if (covered) {
      this.boardResetButton.disableInteractive();
      this.statusButton.disableInteractive();
    } else {
      this.boardResetButton.setInteractive({ useHandCursor: true });
      this.statusButton.setInteractive({ useHandCursor: true });
    }
  }
```

At the end of `renderStats`, keep an open panel current:

```ts
    // A turn can animate underneath an open panel; without this it would show
    // the stats from before the event that just resolved.
    if (this.statusUi.visible) this.renderStatus();
```

- [ ] **Step 7: Add the panel's fixed strings to `UI_TEXT`**

In `src/core/life/board.ts`:

```ts
  // The status panel.
  'ステータスとじる▶' +
```

- [ ] **Step 8: Run the tests to verify they pass**

Run: `pnpm test && pnpm lint`
Expected: all green.

- [ ] **Step 9: Verify by hand**

Run `pnpm dev`, open `?debug=true`, claim two seats (two browser windows, or
one window plus an incognito one), start, and check:

- ステータス opens the panel; every player's name is in their seat's colour;
  `▶` marks the current turn and `（あなた）` your own row.
- とじる closes it, and ルーレット still responds afterwards.
- With the panel open, tapping where リセット sits does **not** reset the
  match; with an event popup open, tapping where ステータス sits does nothing.
- The panel's numbers update when a turn resolves underneath it.

- [ ] **Step 10: Commit**

```bash
git add src/scenes/LifeScene.ts src/core/life/board.ts src/__tests__/lifeStatus.test.ts
git commit -m "人生ゲーム: a panel showing every player's stats"
```

---

### Task 8: Ship it

**Files:** none — verification and release only.

- [ ] **Step 1: Full verification**

Run: `pnpm test && pnpm lint && pnpm build`
Expected: all three green. `pnpm build` runs `tsc --noEmit` first, which is the
only check that `claimSeat`'s new argument reached every call site.

- [ ] **Step 2: Make the deploy workflow watch the rules file**

`.github/workflows/deploy.yml` already deploys `hosting,functions,firestore:rules`
together on a push to `main`, so the new client and the new rules go live in one
step and no manual deploy is needed. But its `paths:` filter does not list
`firestore.rules` — a rules-only change would silently never deploy, and this
change depends on the rules landing. Add it to the list, after `'firestore.json'`'s
neighbours:

```yaml
      - 'firebase.json'
      - 'firestore.rules'
      - '.firebaserc'
```

Commit:

```bash
git add .github/workflows/deploy.yml
git commit -m "Deploy: redeploy when the Firestore rules change"
```

- [ ] **Step 3: Open the pull request**

```bash
git push -u origin feat/life-names-and-status
gh pr create --title "人生ゲーム: names, a status panel, and whose event" --body "$(cat <<'EOF'
## What

- **Players name themselves.** Tapping a free seat in the lobby opens the
  existing IME-friendly modal; the name rides in the room as `names`, parallel
  to `seats`, and becomes that player's name for the match. P1–P4 are seat
  labels now, not names.
- **ステータス panel.** A button under the board opens everyone's six stats,
  with `▶` on the current turn and `（あなた）` on your own row.
- **The event popup says whose event it is** — `あなたのイベント` /
  `さくら のイベント`, in that player's colour.
- **A colour belongs to a seat.** `TOKEN_COLORS` was keyed by player index, so
  a P1+P3 room drew P3 in P2's green. `src/ui/playerColors.ts` is keyed by seat
  and used by the lobby row, the token, the panel, the popup and the result.

## Heads-up: this rejects writes from the deployed client

`firestore.rules` now requires `names`, so a client loaded before this deploys
can no longer write. A lobby in flight at deploy time needs a reload and a
リセット. Reads are unaffected — every read path (`nameAt`, `startMatch`'s
`SEAT_LABELS` fallback) is total against a document written before the change.

## Testing

`pnpm test`, `pnpm lint`, `pnpm build`. New core tests cover `names` through
claim/release/start/reset, `nameAt`'s defensive cases and `seatOfPlayer`;
new scene-glue tests cover the status rows and the popup header. Verified by
hand in two browsers with `?debug=true`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01PoRwixetZQ6FxzPJjeNLzu
EOF
)"
```

- [ ] **Step 4: Watch for the Codex review**

REQUIRED SUB-SKILL: `watching-github-pr-activity`. Codex reviews
asynchronously; do not merge before its review lands.

- [ ] **Step 5: Address the review, then squash and merge**

Fix anything Codex raises (REQUIRED SUB-SKILL: `superpowers:receiving-code-review`
— verify each point rather than implementing it on sight). Once it approves:

```bash
gh pr merge --squash
```

- [ ] **Step 6: Return to main**

REQUIRED SUB-SKILL: `returning-to-main-after-merge`.
